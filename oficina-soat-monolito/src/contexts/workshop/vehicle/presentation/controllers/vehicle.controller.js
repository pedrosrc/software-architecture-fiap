import logger from '../../../../../shared/observability/logger.js'
import { VehicleService } from "../../application/services/vehicle.service.js";
import { VehicleRepository } from "../../infra/prisma/vehicle.repository.js";
import { ownerScope } from '../../../../../shared/auth/ownership.js';
import { ClientRepository } from "../../../../identity/client/infra/prisma/client.repository.js";
import { rethrowConflict } from '../../../../../shared/database/conflict.js'

const vehicleRepo = new VehicleRepository();
const clientRepo = new ClientRepository();

const vehicleService = new VehicleService(vehicleRepo, clientRepo);

export class VehicleController {
  static async create(req, res) {
    try {
      const { errors, notFound, vehicle } = await vehicleService.create(req.body, ownerScope(req.user));
      if (errors) return res.status(notFound ? 404 : 400).json({ error: errors });
      return res.status(201).json(vehicle);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async get(req, res) {
    try {
      const { errors, vehicle } = await vehicleService.get(req.params.id, ownerScope(req.user));
      if (errors) return res.status(404).json({ error: errors });
      return res.status(200).json(vehicle);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async list(req, res) {
    try {
      const { vehicles } = await vehicleService.list(ownerScope(req.user));
      return res.status(200).json(vehicles);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async update(req, res) {
    try {
      const { errors, notFound, vehicle } = await vehicleService.update(req.params.id, req.body, ownerScope(req.user));
      if (errors) return res.status(notFound ? 404 : 400).json({ error: errors });
      return res.status(200).json(vehicle);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async restore(req, res) {
    try {
      const {errors, vehicle } = await vehicleService.restore(req.params.id);
      if (errors) return res.status(400).json({ error: errors });
      res.status(200).json(vehicle);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }

  static async delete(req, res) {
    try {
      const { errors, notFound } = await vehicleService.delete(req.params.id, ownerScope(req.user));
      if (errors?.length > 0) return res.status(notFound ? 404 : 400).json({ error: errors });
      return res.sendStatus(204);
    } catch (error) {
      rethrowConflict(error)
      logger.error(error)
      return res.status(500).json({ error: "Internal server error" });
    }
  }
}
