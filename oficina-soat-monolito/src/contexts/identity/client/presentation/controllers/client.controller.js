import logger from '../../../../../shared/observability/logger.js'
import { ClientService } from "../../application/services/client.service.js";
import { ClientRepository } from "../../infra/prisma/client.repository.js";
import { ownerScope } from '../../../../../shared/auth/ownership.js';
import { UserRepository } from "../../../auth/infra/prisma/user.repository.js";
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const clientRepo = new ClientRepository();
const userRepo = new UserRepository();

const clientService = new ClientService(clientRepo, userRepo);

export class ClientController {
  static async get(req, res) {
    try {
      const { errors, client } = await clientService.get(req.params.id, ownerScope(req.user));
      if (errors) return res.status(404).json({ error: errors });
      return res.status(200).json(client);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async getOwn(req, res) {
    try {
      const { errors, client } = await clientService.getOwn(req.user.id);
      if (errors) return res.status(404).json({ error: errors });
      return res.status(200).json(client);
    } catch (error) {
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async createOwn(req, res) {
    try {
      const { errors, client } = await clientService.createOwn(req.user.id, req.body);
      if (errors) return res.status(400).json({ error: errors });
      return res.status(201).json(client);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async list(req, res) {
    try {
      const { clients } = await clientService.list();
      return res.status(200).json(clients);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async create(req, res) {
    try {
      const { errors, client } = await clientService.create(req.body);
      if (errors) return res.status(400).json({ error: errors });
      return res.status(201).json(client);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async update(req, res) {
    try {
      const { errors, notFound, client } = await clientService.update(req.params.id, req.body, ownerScope(req.user));
      if (errors) return res.status(notFound ? 404 : 400).json({ error: errors });
      return res.status(200).json(client);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async restore(req, res) {
    try {
      const { errors, client } = await clientService.restore(req.params.id);
      if (errors) return res.status(400).json({ error: errors });
      return res.status(200).json(client);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async delete(req, res) {
    try {
      const { errors, notFound } = await clientService.delete(req.params.id, ownerScope(req.user));
      if (errors) return res.status(notFound ? 404 : 400).json({ error: errors });
      return res.sendStatus(204);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async findByDocument(req, res) {
    try {
      const { errors, client } = await clientService.findByDocument(req.body?.document, ownerScope(req.user));
      if (errors) return res.status(404).json({ error: errors });
      return res.status(200).json(client);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }
}