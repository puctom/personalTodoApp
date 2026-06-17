package app.todo.project;

import app.todo.api.ProjectsApi;
import app.todo.api.model.Project;
import app.todo.api.model.ProjectCategoryInput;
import app.todo.api.model.ProjectInput;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class ProjectController implements ProjectsApi {

  private final ProjectService projectService;

  public ProjectController(ProjectService projectService) {
    this.projectService = projectService;
  }

  @Override
  public ResponseEntity<List<Project>> listProjects() {
    return ResponseEntity.ok(projectService.list());
  }

  @Override
  public ResponseEntity<Project> createProject(ProjectInput projectInput) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(projectService.create(projectInput.getName()));
  }

  @Override
  public ResponseEntity<Project> updateProject(Long id, ProjectInput projectInput) {
    return ResponseEntity.ok(
        projectService.update(id, projectInput.getName(), projectInput.getArchived()));
  }

  @Override
  public ResponseEntity<Void> deleteProject(Long id) {
    projectService.delete(id);
    return ResponseEntity.noContent().build();
  }

  @Override
  public ResponseEntity<Project> addProjectCategory(
      Long id, ProjectCategoryInput projectCategoryInput) {
    return ResponseEntity.ok(projectService.addCategory(id, projectCategoryInput.getCategoryId()));
  }

  @Override
  public ResponseEntity<Void> removeProjectCategory(Long id, Long categoryId) {
    projectService.removeCategory(id, categoryId);
    return ResponseEntity.noContent().build();
  }
}
