import { z } from 'zod';
import { AMBULANCE_STATUSES } from '../types/ambulance.js';
import { INSPECTION_ITEM_KEYS } from '../models/VehicleInspection.js';
import { DRIVER_INCIDENT_CATEGORIES } from '../models/DriverIncident.js';
import { DRIVER_DOCUMENT_TYPES } from '../models/DriverDocument.js';
import { AMBULANCE_LOG_TYPES } from '../models/AmbulanceMaintenanceLog.js';

const lat = z.number().min(-90).max(90);
const lng = z.number().min(-180).max(180);

export const driverBreakSchema = z.object({
  onBreak: z.boolean(),
  reason: z.string().trim().max(200).optional(),
}).strict();

export const vehicleReadinessSchema = z.object({
  status: z.enum([
    'AVAILABLE',
    'ON_BREAK',
    'REFUELING',
    'CLEANING',
    'RESTOCKING',
    'MAINTENANCE',
    'UNAVAILABLE',
  ]),
  reason: z.string().trim().max(200).optional(),
}).strict();

export const vehicleInspectionItemSchema = z.object({
  key: z.enum(INSPECTION_ITEM_KEYS),
  label: z.string().trim().min(2).max(120),
  passed: z.boolean(),
  safetyCritical: z.boolean().default(false),
  notes: z.string().trim().max(400).optional(),
}).strict();

export const submitVehicleInspectionSchema = z.object({
  inspectionType: z.enum(['PRE_DUTY', 'POST_TRIP', 'PERIODIC']).default('PRE_DUTY'),
  items: z.array(vehicleInspectionItemSchema).min(1).max(20),
  fuelLevelPercent: z.number().min(0).max(100).optional(),
  odometerKm: z.number().min(0).max(2_000_000).optional(),
  issueSummary: z.string().trim().max(1000).optional(),
  photoUrls: z.array(z.string().trim().max(2000)).max(6).default([]),
}).strict();

export const reportDriverIncidentSchema = z.object({
  category: z.enum(DRIVER_INCIDENT_CATEGORIES),
  severity: z.enum(['HIGH', 'CRITICAL']).default('CRITICAL'),
  description: z.string().trim().max(1000).optional(),
  latitude: lat.optional(),
  longitude: lng.optional(),
  requestReassignment: z.boolean().optional(),
}).strict();

export const resolveIncidentSchema = z.object({
  notes: z.string().trim().max(500).optional(),
  reason: z.string().trim().max(500).optional(),
}).strict();

export const submitDriverDocumentSchema = z.object({
  documentType: z.enum(DRIVER_DOCUMENT_TYPES),
  title: z.string().trim().min(2).max(140),
  documentNumber: z.string().trim().min(2).max(100),
  issuedAt: z.coerce.date().optional(),
  expiresAt: z.coerce.date().optional(),
  fileUrl: z.string().trim().max(500).optional(),
}).strict();

export const verifyDriverDocumentSchema = z.object({
  verificationStatus: z.enum(['VERIFIED', 'REJECTED', 'PENDING']),
  rejectionReason: z.string().trim().max(400).optional(),
}).strict();

export const createAmbulanceLogSchema = z.object({
  logType: z.enum(AMBULANCE_LOG_TYPES),
  title: z.string().trim().min(2).max(160),
  details: z.string().trim().max(1000).optional(),
  quantity: z.number().finite().optional(),
  unit: z.string().trim().max(40).optional(),
  costInr: z.number().min(0).optional(),
  odometerKm: z.number().min(0).optional(),
  fuelLevelPercent: z.number().min(0).max(100).optional(),
  expiresAt: z.coerce.date().optional(),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  resolved: z.boolean().optional(),
}).strict();

export const tripExceptionSchema = z.object({
  outcome: z.enum([
    'PATIENT_NOT_FOUND',
    'TRANSPORT_REFUSED',
    'AMBULANCE_BREAKDOWN',
    'HOSPITAL_DIVERSION',
    'BACKUP_REQUIRED',
    'CANCELLED',
  ]),
  reason: z.string().trim().min(3).max(500),
  diversionHospitalId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  idempotencyKey: z.string().trim().max(120).optional(),
}).strict();

export const hospitalAcknowledgeTripSchema = z.object({
  receivingDepartment: z.string().trim().min(2).max(120).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict();

export const hospitalHandoverConfirmSchema = z.object({
  receivingDepartment: z.string().trim().min(2).max(120).optional(),
  handoverNotes: z.string().trim().max(1000).optional(),
}).strict();

export const analyticsRangeQuerySchema = z.object({
  from: z.string().datetime().transform((v) => new Date(v)).optional(),
  to: z.string().datetime().transform((v) => new Date(v)).optional(),
  days: z.coerce.number().int().min(1).max(365).default(30),
}).strict();

export const extendedLocationUpdateSchema = z.object({
  latitude: lat,
  longitude: lng,
  accuracy: z.number().finite().min(0).max(1000),
  timestamp: z.coerce.date(),
  heading: z.number().min(0).max(360).optional(),
  speed: z.number().min(0).max(120).optional(),
}).strict();

export const allowedAmbulanceReadinessSet = new Set(AMBULANCE_STATUSES);
