export class InventoryValidator {
  constructor(inventoryRepository) {
    this.inventoryRepository = inventoryRepository;
    this.errors = [];
  }

  async validateGet(id) {
    if (!id) {
      this.errors.push("ID é obrigatório");
    }
    return this.errors;
  }
}
