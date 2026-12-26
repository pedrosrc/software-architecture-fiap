import prisma from "../../../../../shared/database/prisma.js"
import { StockTransaction } from "../../domain/entities/stock-transaction.entity.js";

export class StockTransactionRepository {
  async create(data) {
    const stockTransaction = await prisma.stockTransaction.create({
      data: {
        items: {
          create: data.items.map(item => ({
            resourceId: item.resourceId,
            quantity: item.quantity,
            type: item.type,
            transactionId: item.transactionId
          }))
        }
      },
      include: {
        items: true
      }
    });
    return new StockTransaction(stockTransaction);
  }

  async findAll() {
    const stockTransactions = await prisma.stockTransaction.findMany({
      where: { deletedAt: null },
      include: { items: true },
      orderBy: { createdAt: 'desc' }
    });
    return stockTransactions.map(st => new StockTransaction(st)) || [];
  }

  async findById(id) {
    const stockTransaction = await prisma.stockTransaction.findUnique({
      where: { id },
      include: { items: true, reservedServiceOrders: { select: { id: true } } }
    });
    return stockTransaction ? new StockTransaction(stockTransaction) : null;
  }

  async softDelete(id) {
    return await prisma.stockTransaction.update({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() }
    });
  }
}