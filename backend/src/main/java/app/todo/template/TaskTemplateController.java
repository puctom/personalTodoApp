package app.todo.template;

import app.todo.api.TaskTemplatesApi;
import app.todo.api.model.TaskTemplate;
import java.util.List;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class TaskTemplateController implements TaskTemplatesApi {

  private final TaskTemplateService taskTemplateService;

  public TaskTemplateController(TaskTemplateService taskTemplateService) {
    this.taskTemplateService = taskTemplateService;
  }

  @Override
  public ResponseEntity<List<TaskTemplate>> listTaskTemplates() {
    return ResponseEntity.ok(taskTemplateService.list());
  }
}
