import { Router } from 'express';
import { validateBody } from '../middlewares/validate.js';
import { geocodeRequestSchema, reverseGeocodeRequestSchema } from '../schemas/geocoding.js';
import { geocodeController, reverseGeocodeController } from '../controllers/geocodingController.js';

export const geocodingRouter = Router();
geocodingRouter.post('/', validateBody(geocodeRequestSchema), geocodeController);
geocodingRouter.post('/reverse', validateBody(reverseGeocodeRequestSchema), reverseGeocodeController);