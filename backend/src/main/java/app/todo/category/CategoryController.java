package app.todo.category;

import app.todo.api.CategoriesApi;
import app.todo.api.model.Category;
import app.todo.api.model.CategoryInput;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class CategoryController implements CategoriesApi {

  private final CategoryService categoryService;

  public CategoryController(CategoryService categoryService) {
    this.categoryService = categoryService;
  }

  @Override
  public ResponseEntity<List<Category>> listCategories() {
    return ResponseEntity.ok(categoryService.list());
  }

  @Override
  public ResponseEntity<Category> createCategory(CategoryInput categoryInput) {
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(categoryService.create(categoryInput.getName()));
  }

  @Override
  public ResponseEntity<Category> updateCategory(Long id, CategoryInput categoryInput) {
    return ResponseEntity.ok(categoryService.update(id, categoryInput.getName()));
  }

  @Override
  public ResponseEntity<Void> deleteCategory(Long id) {
    categoryService.delete(id);
    return ResponseEntity.noContent().build();
  }
}
