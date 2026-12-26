import prisma from "../../../../../shared/database/prisma.js"
import { Inventory } from "../../domain/entities/inventory.entity.js";

export class InventoryRepository {
  async findAll() {
    const inventories = await prisma.inventory.findMany({include: { resource: true } });
    return inventories.map(inventory => new Inventory(inventory)) || [];
  }

  async findManyByCondition(condition){
    return await prisma.inventory.findMany(condition);
  }

  async findById(id) {
    const inventory = await prisma.inventory.findUnique({ where: { id }, include: { resource: true } });
    return inventory ? new Inventory(inventory) : null;
  }

  async findByResourceId(resourceId) {
    const inventory = await prisma.inventory.findUnique({ where: { resourceId }, include: { resource: true } });
    return inventory ? new Inventory(inventory) : null;
  }

  async create(data) {
    const inventory = await prisma.inventory.create({ data });
    return new Inventory(inventory);
  }

  async update(id, data) {
    const inventory = await prisma.inventory.update({
      where: { id },
      data,
    });
    return new Inventory(inventory);
  }

  async increment(resourceId, quantity) {
    await prisma.inventory.upsert({
      where: { resourceId },
      update: { quantity: { increment: quantity } },
      create: { resourceId, quantity },
    });
  }

  async decrementIfAvailable(resourceId, quantity) {
    const { count } = await prisma.inventory.updateMany({
      where: { resourceId, quantity: { gte: quantity } },
      data: { quantity: { decrement: quantity } },
    });
    return count === 1;
  }

  async decrementToZeroFloor(resourceId, quantity) {
    await prisma.$executeRaw`UPDATE "Inventory" SET "quantity" = GREATEST("quantity" - ${quantity}, 0), "updatedAt" = NOW() WHERE "resourceId" = ${resourceId}`;
  }
}
