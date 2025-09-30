import { Injectable, ConflictException, Logger, InternalServerErrorException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { User } from '@prisma/client';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserNotFoundException } from '../common/exceptions/user-not-found.exception';
import * as bcrypt from 'bcrypt';
import * as fs from 'fs/promises';
import * as path from 'path';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(private prisma: PrismaService) {}

  async create(
    createUserDto: CreateUserDto,
    file?: Express.Multer.File,
  ): Promise<Omit<User, 'password'>> {
    try {
      this.logger.log(`Creating user with email: ${createUserDto.email}`);
      
      // Email uniqueness check
      const existingUser = await this.prisma.user.findUnique({
        where: { email: createUserDto.email },
      });

      if (existingUser) {
        this.logger.warn(`User with email ${createUserDto.email} already exists`);
        throw new ConflictException('User with this email already exists');
      }

      // Hash password
      this.logger.debug('Hashing password...');
      const hashedPassword = await bcrypt.hash(createUserDto.password, 10);

      // Agar rasm yuklangan bo'lsa, path ni saqlash
      const picturePath = file ? `uploads/users/${file.filename}` : null;
      
      if (file) {
        this.logger.log(`File uploaded: ${file.filename}`);
      }

      // User yaratish
      this.logger.debug('Creating user in database...');
      const user = await this.prisma.user.create({
        data: {
          email: createUserDto.email,
          name: createUserDto.name,
          password: hashedPassword,
          picture: picturePath,
        },
      });

      this.logger.log(`User created successfully with ID: ${user.id}`);

      const { password, ...result } = user;
      return result;
    } catch (error) {
      this.logger.error('Error creating user:', error);
      
      // Agar file yuklangan bo'lsa va xato bo'lsa, faylni o'chirish
      if (file) {
        try {
          await fs.unlink(path.join(process.cwd(), `uploads/users/${file.filename}`));
          this.logger.debug('Uploaded file cleaned up after error');
        } catch (unlinkError) {
          this.logger.error('Error deleting uploaded file:', unlinkError);
        }
      }
      
      if (error instanceof ConflictException) {
        throw error;
      }
      
      throw new InternalServerErrorException('Failed to create user');
    }
  }

  async findAll(): Promise<Omit<User, 'password'>[]> {
    try {
      this.logger.log('Fetching all users');
      const users = await this.prisma.user.findMany({
        select: {
          id: true,
          email: true,
          name: true,
          picture: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      this.logger.log(`Found ${users.length} users`);
      return users;
    } catch (error) {
      this.logger.error('Error fetching users:', error);
      throw new InternalServerErrorException('Failed to fetch users');
    }
  }

  async findOne(id: number): Promise<Omit<User, 'password'>> {
    try {
      this.logger.log(`Fetching user with ID: ${id}`);
      const user = await this.prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          name: true,
          picture: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!user) {
        this.logger.warn(`User with ID ${id} not found`);
        throw new UserNotFoundException(id);
      }

      return user;
    } catch (error) {
      this.logger.error(`Error fetching user with ID ${id}:`, error);
      if (error instanceof UserNotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Failed to fetch user');
    }
  }

  async update(
    id: number,
    updateUserDto: UpdateUserDto,
    file?: Express.Multer.File,
  ): Promise<Omit<User, 'password'>> {
    try {
      this.logger.log(`Updating user with ID: ${id}`);
      const user = await this.findOne(id);

      if (updateUserDto.password) {
        this.logger.debug('Hashing new password...');
        updateUserDto.password = await bcrypt.hash(updateUserDto.password, 10);
      }

      let picturePath = user.picture;
      if (file) {
        this.logger.log(`New file uploaded: ${file.filename}`);
        
        // Eski rasmni o'chirish
        if (user.picture) {
          try {
            await fs.unlink(path.join(process.cwd(), user.picture));
            this.logger.debug('Old picture deleted');
          } catch (error) {
            this.logger.error('Error deleting old picture:', error);
          }
        }
        picturePath = `uploads/users/${file.filename}`;
      }

      const updatedUser = await this.prisma.user.update({
        where: { id },
        data: {
          ...updateUserDto,
          picture: picturePath,
        },
      });

      this.logger.log(`User with ID ${id} updated successfully`);

      const { password, ...result } = updatedUser;
      return result;
    } catch (error) {
      this.logger.error(`Error updating user with ID ${id}:`, error);
      
      // Cleanup file if error occurred
      if (file) {
        try {
          await fs.unlink(path.join(process.cwd(), `uploads/users/${file.filename}`));
        } catch (unlinkError) {
          this.logger.error('Error deleting uploaded file:', unlinkError);
        }
      }
      
      if (error instanceof UserNotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Failed to update user');
    }
  }

  async uploadPicture(
    id: number,
    file: Express.Multer.File,
  ): Promise<Omit<User, 'password'>> {
    try {
      this.logger.log(`Uploading picture for user ID: ${id}`);
      const user = await this.findOne(id);

      // Eski rasmni o'chirish
      if (user.picture) {
        try {
          await fs.unlink(path.join(process.cwd(), user.picture));
          this.logger.debug('Old picture deleted');
        } catch (error) {
          this.logger.error('Error deleting old picture:', error);
        }
      }

      const picturePath = `uploads/users/${file.filename}`;

      const updatedUser = await this.prisma.user.update({
        where: { id },
        data: { picture: picturePath },
      });

      this.logger.log(`Picture uploaded successfully for user ID: ${id}`);

      const { password, ...result } = updatedUser;
      return result;
    } catch (error) {
      this.logger.error(`Error uploading picture for user ID ${id}:`, error);
      
      if (error instanceof UserNotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Failed to upload picture');
    }
  }

  async deletePicture(id: number): Promise<Omit<User, 'password'>> {
    try {
      this.logger.log(`Deleting picture for user ID: ${id}`);
      const user = await this.findOne(id);

      if (user.picture) {
        try {
          await fs.unlink(path.join(process.cwd(), user.picture));
          this.logger.debug('Picture file deleted');
        } catch (error) {
          this.logger.error('Error deleting picture file:', error);
        }

        const updatedUser = await this.prisma.user.update({
          where: { id },
          data: { picture: null },
        });

        this.logger.log(`Picture deleted successfully for user ID: ${id}`);

        const { password, ...result } = updatedUser;
        return result;
      }

      return user;
    } catch (error) {
      this.logger.error(`Error deleting picture for user ID ${id}:`, error);
      
      if (error instanceof UserNotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Failed to delete picture');
    }
  }

  async remove(id: number): Promise<void> {
    try {
      this.logger.log(`Deleting user with ID: ${id}`);
      const user = await this.findOne(id);

      // Rasmni o'chirish
      if (user.picture) {
        try {
          await fs.unlink(path.join(process.cwd(), user.picture));
          this.logger.debug('User picture deleted');
        } catch (error) {
          this.logger.error('Error deleting user picture:', error);
        }
      }

      await this.prisma.user.delete({
        where: { id },
      });

      this.logger.log(`User with ID ${id} deleted successfully`);
    } catch (error) {
      this.logger.error(`Error deleting user with ID ${id}:`, error);
      
      if (error instanceof UserNotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Failed to delete user');
    }
  }
}