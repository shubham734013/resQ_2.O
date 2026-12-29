import { Router, type Request, type Response, type NextFunction } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { authorizeRole } from '../middlewares/authorizeRole.js';
import { validateBody } from '../middlewares/validate.js';
import { z } from 'zod';
import {
  driverUpdateSchema, driverStatusSchema, driverDutyToggleSchema, ambulanceLocationUpdateSchema,
  driverRequestQuerySchema, driverTripQuerySchema,
} from '../schemas/ambulance.js';
import * as c from '../controllers/ambulanceOperationsController.js';
import * as dispatch from '../controllers/dispatchController.js';
import * as dops from '../controllers/driverOperationsController.js';
import {
  driverBreakSchema,
  vehicleReadinessSchema,
  submitVehicleInspectionSchema,
  reportDriverIncidentSchema,
  submitDriverDocumentSchema,
  createAmbulanceLogSchema,
  tripExceptionSchema,
} from '../schemas/driverOperations.js';

const validateQuery=(schema:z.ZodType)=>(req:Request,res:Response,next:NextFunction):void=>{const result=schema.safeParse(req.query);if(!result.success){next(result.error);return;}res.locals.validatedQuery=result.data;next();};

const driver=Router();
driver.use(authenticate,authorizeRole('AMBULANCE_DRIVER'));
driver.get('/profile',c.driverProfile);
driver.patch('/profile',validateBody(driverUpdateSchema.omit({password:true})),c.driverProfileUpdate);
driver.get('/status',c.driverStatus);
driver.patch('/status',validateBody(driverStatusSchema),c.driverStatusUpdate);
driver.get('/duty',c.driverDutyStatus);
driver.post('/duty/start',validateBody(ambulanceLocationUpdateSchema),c.driverDutyStart);
driver.post('/duty/end',c.driverDutyEnd);
driver.post('/duty/toggle',validateBody(driverDutyToggleSchema),c.driverDutyToggle);
driver.patch('/location',validateBody(ambulanceLocationUpdateSchema),c.driverLocationUpdate);
driver.get('/dispatch-offers',dispatch.driverOffers);
driver.post('/dispatch-offers/:id/accept',dispatch.driverAcceptOffer);
driver.post('/dispatch-offers/:id/reject',dispatch.driverRejectOffer);
driver.get('/requests',validateQuery(driverRequestQuerySchema),c.driverRequests);
driver.get('/requests/:id',c.driverRequest);
driver.post('/requests/:id/accept',c.driverAccept);
driver.post('/requests/:id/reject',c.driverReject);
driver.get('/trips',validateQuery(driverTripQuerySchema),c.driverTrips);
driver.get('/trips/:id',c.driverTrip);
const tripPickupBodySchema = z.object({
  otp: z.string().trim().max(12).optional(),
  overrideReason: z.string().trim().max(300).optional(),
}).strict().optional();

const tripCompleteBodySchema = z.object({
  postTripTurnover: z.boolean().optional(),
  idempotencyKey: z.string().trim().max(100).optional(),
}).strict().optional();

driver.post('/trips/:id/arrived-pickup',c.arrivedPickup);
driver.post('/trips/:id/patient-picked-up',validateBody(tripPickupBodySchema),c.patientPickedUp);
driver.post('/trips/:id/arrived-hospital',c.arrivedHospital);
driver.post('/trips/:id/complete',validateBody(tripCompleteBodySchema),c.completeTrip);
driver.post('/trips/:id/cancel',c.cancelTrip);
driver.post('/trips/:id/exception', validateBody(tripExceptionSchema), dops.tripException);

// Advanced driver duty, readiness, inspection, SOS, documents, ambulance logs & analytics
driver.post('/break', validateBody(driverBreakSchema), dops.toggleBreak);
driver.post('/readiness', validateBody(vehicleReadinessSchema), dops.updateReadiness);
driver.get('/shifts', dops.listShifts);
driver.get('/inspections', dops.listInspections);
driver.post('/inspections', validateBody(submitVehicleInspectionSchema), dops.submitInspection);
driver.get('/incidents', dops.listIncidents);
driver.post('/incidents', validateBody(reportDriverIncidentSchema), dops.reportIncident);
driver.get('/documents', dops.listDocuments);
driver.post('/documents', validateBody(submitDriverDocumentSchema), dops.submitDocument);
driver.get('/ambulance', dops.getAmbulanceOverview);
driver.post('/ambulance/logs', validateBody(createAmbulanceLogSchema), dops.createAmbulanceLog);
driver.get('/analytics', dops.getAnalytics);
driver.get('/settings', dops.getDriverSettings);
driver.patch('/settings', dops.updateDriverSettings);

export const ambulanceDriverRouter=driver;
