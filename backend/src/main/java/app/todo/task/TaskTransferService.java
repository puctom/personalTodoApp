package app.todo.task;

import static app.todo.db.Tables.CATEGORIES;
import static app.todo.db.Tables.PROJECTS;
import static app.todo.db.Tables.PROJECT_CATEGORIES;
import static app.todo.db.Tables.TASKS;
import static app.todo.db.Tables.TASK_CATEGORIES;
import static app.todo.db.Tables.TASK_LINKS;

import app.todo.api.model.ExportCategory;
import app.todo.api.model.ExportLink;
import app.todo.api.model.ExportProject;
import app.todo.api.model.ExportTask;
import app.todo.api.model.ImportResult;
import app.todo.api.model.TaskExport;
import app.todo.api.model.TaskStatus;
import app.todo.auth.CurrentUser;
import app.todo.common.BadRequestException;
import app.todo.db.tables.records.TasksRecord;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import org.jooq.DSLContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Export/import of the user's tasks as a portable bundle (categories/projects
 * referenced by name; links by task index). Import appends — it reuses existing
 * categories/projects by name and creates the rest — in one transaction. All
 * access is scoped to the authenticated user (hard rule 5).
 */
@Service
public class TaskTransferService {

  static final int EXPORT_VERSION = 1;

  private final DSLContext dsl;
  private final CurrentUser currentUser;

  public TaskTransferService(DSLContext dsl, CurrentUser currentUser) {
    this.dsl = dsl;
    this.currentUser = currentUser;
  }

  public TaskExport export() {
    long uid = currentUser.id();

    Map<Long, String> catNameById = new HashMap<>();
    List<ExportCategory> categories = new ArrayList<>();
    dsl.selectFrom(CATEGORIES)
        .where(CATEGORIES.USER_ID.eq(uid))
        .orderBy(CATEGORIES.NAME.asc())
        .forEach(
            c -> {
              catNameById.put(c.getId(), c.getName());
              categories.add(new ExportCategory().name(c.getName()));
            });

    var projectRecords =
        dsl.selectFrom(PROJECTS)
            .where(PROJECTS.USER_ID.eq(uid))
            .orderBy(PROJECTS.NAME.asc())
            .fetch();
    Map<Long, String> projNameById = new HashMap<>();
    projectRecords.forEach(p -> projNameById.put(p.getId(), p.getName()));
    Map<Long, List<Long>> impliedByProject =
        projectRecords.isEmpty()
            ? Map.of()
            : dsl.select(PROJECT_CATEGORIES.PROJECT_ID, PROJECT_CATEGORIES.CATEGORY_ID)
                .from(PROJECT_CATEGORIES)
                .where(PROJECT_CATEGORIES.PROJECT_ID.in(projNameById.keySet()))
                .fetchGroups(PROJECT_CATEGORIES.PROJECT_ID, PROJECT_CATEGORIES.CATEGORY_ID);
    List<ExportProject> projects =
        projectRecords.stream()
            .map(
                p ->
                    new ExportProject()
                        .name(p.getName())
                        .archived(p.getArchived())
                        .categoryNames(
                            namesOf(impliedByProject.getOrDefault(p.getId(), List.of()), catNameById)))
            .toList();

    List<TasksRecord> taskRecords =
        dsl.selectFrom(TASKS)
            .where(TASKS.USER_ID.eq(uid))
            .and(TASKS.DELETED_AT.isNull())
            .orderBy(TASKS.ID.asc())
            .fetch();
    List<Long> taskIds = taskRecords.stream().map(TasksRecord::getId).toList();
    Map<Long, Integer> indexById = new HashMap<>();
    for (int i = 0; i < taskIds.size(); i++) {
      indexById.put(taskIds.get(i), i);
    }
    Map<Long, List<Long>> catsByTask =
        taskIds.isEmpty()
            ? Map.of()
            : dsl.select(TASK_CATEGORIES.TASK_ID, TASK_CATEGORIES.CATEGORY_ID)
                .from(TASK_CATEGORIES)
                .where(TASK_CATEGORIES.TASK_ID.in(taskIds))
                .fetchGroups(TASK_CATEGORIES.TASK_ID, TASK_CATEGORIES.CATEGORY_ID);

    List<ExportTask> tasks =
        taskRecords.stream()
            .map(
                r ->
                    new ExportTask()
                        .title(r.getTitle())
                        .descriptionMd(r.getDescriptionMd())
                        .location(r.getLocation())
                        .status(TaskStatus.fromValue(r.getStatus().getLiteral()))
                        .priority(r.getPriority().intValue())
                        .dueTime(r.getDueTime())
                        .scheduledAt(r.getScheduledAt())
                        .estimateMinutes(r.getEstimateMinutes())
                        .completedAt(r.getCompletedAt())
                        .createdAt(r.getCreatedAt())
                        .updatedAt(r.getUpdatedAt())
                        .categoryNames(
                            namesOf(catsByTask.getOrDefault(r.getId(), List.of()), catNameById))
                        .projectName(
                            r.getProjectId() == null ? null : projNameById.get(r.getProjectId())))
            .toList();

    List<ExportLink> links = List.of();
    if (!taskIds.isEmpty()) {
      links =
          dsl.select(TASK_LINKS.FROM_TASK_ID, TASK_LINKS.TO_TASK_ID)
              .from(TASK_LINKS)
              .where(TASK_LINKS.FROM_TASK_ID.in(taskIds).and(TASK_LINKS.TO_TASK_ID.in(taskIds)))
              .fetch()
              .map(
                  rec ->
                      new ExportLink()
                          .fromIndex(indexById.get(rec.value1()))
                          .toIndex(indexById.get(rec.value2())));
    }

    return new TaskExport()
        .version(EXPORT_VERSION)
        .exportedAt(OffsetDateTime.now())
        .categories(categories)
        .projects(projects)
        .tasks(tasks)
        .links(links);
  }

  @Transactional
  public ImportResult importBundle(TaskExport bundle) {
    if (bundle.getVersion() == null || bundle.getVersion() != EXPORT_VERSION) {
      throw new BadRequestException("Unsupported export version: " + bundle.getVersion());
    }
    long uid = currentUser.id();

    // 1. Categories: load existing (name -> id), then create every missing name
    // referenced anywhere in the bundle.
    Map<String, Long> catIdByName = new HashMap<>();
    dsl.select(CATEGORIES.NAME, CATEGORIES.ID)
        .from(CATEGORIES)
        .where(CATEGORIES.USER_ID.eq(uid))
        .forEach(r -> catIdByName.put(r.value1(), r.value2()));

    Set<String> neededCats = new LinkedHashSet<>();
    safe(bundle.getCategories()).forEach(c -> add(neededCats, c.getName()));
    safe(bundle.getProjects())
        .forEach(p -> safe(p.getCategoryNames()).forEach(n -> add(neededCats, n)));
    safe(bundle.getTasks()).forEach(t -> safe(t.getCategoryNames()).forEach(n -> add(neededCats, n)));

    int createdCategories = 0;
    for (String name : neededCats) {
      if (!catIdByName.containsKey(name)) {
        catIdByName.put(name, createCategory(uid, name));
        createdCategories++;
      }
    }

    // 2. Projects: load existing; create missing (seeding implied categories for
    // newly created ones only — existing projects are left untouched).
    Map<String, Long> projIdByName = new HashMap<>();
    dsl.select(PROJECTS.NAME, PROJECTS.ID)
        .from(PROJECTS)
        .where(PROJECTS.USER_ID.eq(uid))
        .forEach(r -> projIdByName.put(r.value1(), r.value2()));

    int createdProjects = 0;
    for (ExportProject p : safe(bundle.getProjects())) {
      if (!projIdByName.containsKey(p.getName())) {
        long pid = createProject(uid, p.getName(), Boolean.TRUE.equals(p.getArchived()));
        projIdByName.put(p.getName(), pid);
        createdProjects++;
        for (String cn : safe(p.getCategoryNames())) {
          Long cid = catIdByName.get(cn);
          if (cid != null) {
            dsl.insertInto(
                    PROJECT_CATEGORIES,
                    PROJECT_CATEGORIES.PROJECT_ID,
                    PROJECT_CATEGORIES.CATEGORY_ID)
                .values(pid, cid)
                .onConflictDoNothing()
                .execute();
          }
        }
      }
    }
    // A task may reference a project not listed in bundle.projects; create it bare.
    for (ExportTask t : safe(bundle.getTasks())) {
      String pn = t.getProjectName();
      if (pn != null && !projIdByName.containsKey(pn)) {
        projIdByName.put(pn, createProject(uid, pn, false));
        createdProjects++;
      }
    }

    // 3. Tasks: insert each, remembering the new id by bundle index for links.
    List<ExportTask> bundleTasks = safe(bundle.getTasks());
    long[] newIds = new long[bundleTasks.size()];
    OffsetDateTime now = OffsetDateTime.now();
    int importedTasks = 0;
    for (int i = 0; i < bundleTasks.size(); i++) {
      ExportTask t = bundleTasks.get(i);
      TasksRecord r = dsl.newRecord(TASKS);
      r.setUserId(uid);
      r.setTitle(t.getTitle());
      r.setDescriptionMd(t.getDescriptionMd() != null ? t.getDescriptionMd() : "");
      r.setLocation(t.getLocation());
      r.setStatus(app.todo.db.enums.TaskStatus.valueOf(t.getStatus().name()));
      r.setPriority(t.getPriority().shortValue());
      r.setDueTime(t.getDueTime());
      r.setScheduledAt(t.getScheduledAt());
      r.setEstimateMinutes(t.getEstimateMinutes());
      r.setProjectId(t.getProjectName() == null ? null : projIdByName.get(t.getProjectName()));
      r.setCreatedAt(t.getCreatedAt() != null ? t.getCreatedAt() : now);
      r.setUpdatedAt(t.getUpdatedAt() != null ? t.getUpdatedAt() : now);
      r.setCompletedAt(t.getCompletedAt());
      r.store();
      r.refresh();
      newIds[i] = r.getId();
      importedTasks++;
      for (String cn : safe(t.getCategoryNames())) {
        Long cid = catIdByName.get(cn);
        if (cid != null) {
          dsl.insertInto(TASK_CATEGORIES, TASK_CATEGORIES.TASK_ID, TASK_CATEGORIES.CATEGORY_ID)
              .values(r.getId(), cid)
              .onConflictDoNothing()
              .execute();
        }
      }
    }

    // 4. Links: remap indices to new ids (skip self, dedupe, from < to).
    int importedLinks = 0;
    for (ExportLink l : safe(bundle.getLinks())) {
      int from = l.getFromIndex();
      int to = l.getToIndex();
      if (from < 0 || from >= newIds.length || to < 0 || to >= newIds.length) {
        throw new BadRequestException("Link references a task index out of range");
      }
      if (from == to) {
        continue;
      }
      long a = Math.min(newIds[from], newIds[to]);
      long b = Math.max(newIds[from], newIds[to]);
      importedLinks +=
          dsl.insertInto(TASK_LINKS, TASK_LINKS.FROM_TASK_ID, TASK_LINKS.TO_TASK_ID)
              .values(a, b)
              .onConflictDoNothing()
              .execute();
    }

    return new ImportResult()
        .importedTasks(importedTasks)
        .createdCategories(createdCategories)
        .createdProjects(createdProjects)
        .importedLinks(importedLinks);
  }

  private long createCategory(long uid, String name) {
    var r = dsl.newRecord(CATEGORIES);
    r.setUserId(uid);
    r.setName(name);
    r.store();
    return r.getId();
  }

  private long createProject(long uid, String name, boolean archived) {
    var r = dsl.newRecord(PROJECTS);
    r.setUserId(uid);
    r.setName(name);
    r.setArchived(archived);
    r.store();
    return r.getId();
  }

  private static List<String> namesOf(List<Long> ids, Map<Long, String> nameById) {
    return ids.stream().map(nameById::get).filter(Objects::nonNull).toList();
  }

  private static <T> List<T> safe(List<T> list) {
    return list == null ? List.of() : list;
  }

  private static void add(Set<String> set, String s) {
    if (s != null) {
      set.add(s);
    }
  }
}
