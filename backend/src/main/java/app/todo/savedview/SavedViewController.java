package app.todo.savedview;

import app.todo.api.SavedViewsApi;
import app.todo.api.model.SavedView;
import app.todo.api.model.SavedViewInput;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SavedViewController implements SavedViewsApi {

  private final SavedViewService savedViewService;

  public SavedViewController(SavedViewService savedViewService) {
    this.savedViewService = savedViewService;
  }

  @Override
  public ResponseEntity<List<SavedView>> listSavedViews() {
    return ResponseEntity.ok(savedViewService.list());
  }

  @Override
  public ResponseEntity<SavedView> createSavedView(SavedViewInput savedViewInput) {
    return ResponseEntity.status(HttpStatus.CREATED).body(savedViewService.create(savedViewInput));
  }

  @Override
  public ResponseEntity<SavedView> updateSavedView(Long id, SavedViewInput savedViewInput) {
    return ResponseEntity.ok(savedViewService.update(id, savedViewInput));
  }

  @Override
  public ResponseEntity<Void> deleteSavedView(Long id) {
    savedViewService.delete(id);
    return ResponseEntity.noContent().build();
  }
}
