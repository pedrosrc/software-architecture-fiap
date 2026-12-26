import prisma from "../../../../../shared/database/prisma.js";
import { generateToken } from "../../../../../shared/auth/jwt.service.js";

export class RefreshTokenRepository {
  async findByToken(token) {
    return await prisma.refreshToken.findUnique({ where: { token }, include: { user: true } });
  }

  async regenerateRefreshToken(tokenData) {
    const { user } = tokenData;
    if (!user) throw new Error("User not found for the provided refresh token");

    const token = generateToken({ id: user.id, email: user.email, name: user.name, type: "access" });
    const refreshToken = generateToken({ id: user.id, email: user.email, name: user.name, type: "refresh" }, "15d");

    await this.create({
      token: refreshToken,
      userId: user.id,
      expiresAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000)
    });

    if (tokenData.id) {
      await this.consume(tokenData.id);
    }

    return { token, refreshToken };
  }

  async consume(id) {
    const { count } = await prisma.refreshToken.deleteMany({ where: { id } });
    return count === 1;
  }

  async getLastRefreshTokenByUserId(userId) {
    return await prisma.refreshToken.findFirst({
      where: { userId },
      include: { user: true },
      orderBy: { createdAt: 'desc' }
    });
  }

  async create(data) {
    return await prisma.refreshToken.create({ data });
  }
}
