import prisma from "../../../../../shared/database/prisma.js";
import { ownClient } from '../../../../../shared/auth/ownership.js';
import { Client } from "../../domain/entities/client.entity.js";
import bcrypt from "bcryptjs";
import { normalizeEmail } from '../../../../../shared/domain/normalize-email.js';

const onlyDigits = (document) => String(document).replace(/\D/g, '');

export class ClientRepository {
  async create(data) {
    const { phone, document, documentType, user, address } = data;

    const result = await prisma.$transaction(async (transaction) => {
      const passwordHash = await bcrypt.hash(user.password, 10);
      const newUser = await transaction.user.create({
        data: {
          email: normalizeEmail(user.email),
          name: user.name,
          password: passwordHash,
          role: "CLIENT",
        },
      });

      const createData = {
        phone,
        document: onlyDigits(document),
        documentType,
        user: { connect: { id: newUser.id } },
      };

      if (address) {
        createData.address = {
          create: {
            street: address.street,
            number: address.number,
            complement: address.complement,
            neighborhood: address.neighborhood,
            city: address.city,
            state: address.state,
            zipCode: address.zipCode,
            country: address.country,
          },
        };
      }

      const client = await transaction.client.create({
        data: createData,
        include: {
          address: true,
          user: true,
        },
      });

      return client;
    });

    return new Client(result);
  }

  async createForUser(userId, { phone, document, address }) {
    const client = await prisma.client.create({
      data: {
        phone: onlyDigits(phone),
        document: onlyDigits(document),
        documentType: 'CPF',
        user: { connect: { id: userId } },
        ...(address && { address: { create: address } }),
      },
      include: { address: true, user: true },
    });
    return new Client(client);
  }

  async findByUserId(userId) {
    const client = await prisma.client.findUnique({ where: { userId }, include: { address: true, user: true } });
    return client ? new Client(client) : null;
  }

  async update(clientId, data) {
    return await prisma.$transaction(async (transaction) => {
      const existingClient = await transaction.client.findUnique({
        where: { id: clientId },
        include: { address: true },
      });
  
      let addressId = existingClient.addressId;
  
      if (data.address) {
        if (addressId) {
          await transaction.address.update({
            where: { id: addressId },
            data: {
              street: data.address.street ?? existingClient.address.street,
              number: data.address.number ?? existingClient.address.number,
              complement: data.address.complement === undefined ? existingClient.address.complement : data.address.complement,
              neighborhood: data.address.neighborhood ?? existingClient.address.neighborhood,
              city: data.address.city ?? existingClient.address.city,
              state: data.address.state ?? existingClient.address.state,
              zipCode: data.address.zipCode ?? existingClient.address.zipCode,
              country: data.address.country ?? existingClient.address.country,
            },
          });
        } else {
          const newAddress = await transaction.address.create({
            data: data.address,
          });
          addressId = newAddress.id;
        }
      }
  
      const updatedClient = await transaction.client.update({
        where: { id: clientId },
        data: {
          phone: data.phone ?? existingClient.phone,
          document: onlyDigits(data.document ?? existingClient.document),
          documentType: data.documentType ?? existingClient.documentType,
          addressId,
        },
        include: {
          address: true
        }
      });
  
      return new Client(updatedClient);
    });
  }

  async softDelete(id) {
    return await prisma.client.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }
  
  async delete(id) {
    return await prisma.client.delete({
      where: { id },
    });
  }
  
  async restore(id) {
    return await prisma.client.update({
      where: { id },
      data: { deletedAt: null },
    });
  }

  async findById(id) {
    const client = await prisma.client.findUnique({
      where: { id },
      include: {
        address: true, 
        vehicles: true,
        proposals: true,
        user: true
      },
    });
    return client ? new Client(client) : null;
  }

  async findOwned(id, scope) {
    const client = await prisma.client.findFirst({
      where: { id, ...ownClient(scope) },
      include: { address: true, vehicles: true, proposals: true, user: true },
    });
    return client ? new Client(client) : null;
  }

  async lockOwned(id, scope) {
    const { count } = await prisma.client.updateMany({
      where: { id, ...ownClient(scope) },
      data: { updatedAt: new Date() },
    });
    return count === 1;
  }

  async lockOwnedByUser(scope) {
    await prisma.client.updateMany({ where: ownClient(scope), data: { updatedAt: new Date() } });
    return prisma.client.findFirst({ where: ownClient(scope), select: { id: true } });
  }

  async findAll() {
    const clients = await prisma.client.findMany({where: { deletedAt: null }});
    return clients.map(client => new Client(client)) || [];
  }

  async findByDocumentAndType(document, documentType) {
    const client = await prisma.client.findFirst({ where: { document: onlyDigits(document), documentType } });
    return client ? new Client(client) : null;
  }

  async findByDocument(document, scope = null) {
    document = document.replaceAll(/\D/g, '');
    const client = await prisma.client.findFirst({
      where: { document, ...ownClient(scope) },
      include: {
        user: true
      }
    });
    return client ? new Client(client) : null;
  }
}
