import type { Request, Response } from 'express';
import { geocodeAddress, reverseGeocodeCoordinates } from '../services/geocodingService.js';

export const geocodeController = async (_req: Request, res: Response): Promise<void> => {
  const body = (res.locals.validatedBody ?? _req.body) as { address: string };
  const data = await geocodeAddress(body.address);
  res.json({ success: true, data });
};

export const reverseGeocodeController = async (_req: Request, res: Response): Promise<void> => {
  const body = (res.locals.validatedBody ?? _req.body) as { latitude: number; longitude: number };
  const data = await reverseGeocodeCoordinates(body.latitude, body.longitude);
  res.json({ success: true, data });
};