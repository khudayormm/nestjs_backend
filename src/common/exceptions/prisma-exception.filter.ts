import { Catch, ArgumentsHost } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter extends BaseExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    switch (exception.code) {
      case 'P2002': // Unique constraint violation
        response.status(409).json({
          statusCode: 409,
          message: 'A record with this value already exists',
          error: 'Conflict',
        });
        break;
      case 'P2025': // Record not found
        response.status(404).json({
          statusCode: 404,
          message: 'Record not found',
          error: 'Not Found',
        });
        break;
      default:
        super.catch(exception, host);
        break;
    }
  }
}