import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import type { z } from 'zod';
import { facilitySearchQuerySchema } from '../schemas/facility.js';
import { getFacilityController, searchFacilitiesController } from '../controllers/facilityController.js';

const validateQuery = (schema: z.ZodType) => (req: Request, res: Response, next: NextFunction): void => {
  const result = schema.safeParse(req.query);
  if (!result.success) { next(result.error); return; }
  res.locals.validatedQuery = result.data;
  next();
};

export const facilityRouter = Router();
facilityRouter.get('/search', validateQuery(facilitySearchQuerySchema), searchFacilitiesController);
// Facility details remain authenticated; public search only returns verified, active listings.
facilityRouter.get('/:id', authenticate, getFacilityController);