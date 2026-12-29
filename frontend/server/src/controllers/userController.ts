import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../types/auth.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as userService from '../services/userService.js';
import { getUserProfile, updateUserProfile } from '../services/authService.js';
import { AmbulanceModel } from '../models/Ambulance.js';

const userId=(req:Request)=>{
  const auth=(req as AuthenticatedRequest).auth;
  if(!auth||auth.role!=='USER')throw new Error('User authentication required');
  return auth.id;
};

export const getProfile=async(req:Request,res:Response)=>sendSuccess(res,await getUserProfile((req as AuthenticatedRequest).auth!));
export const updateProfile=async(req:Request,res:Response)=>sendSuccess(res,await updateUserProfile((req as AuthenticatedRequest).auth!,req.body));
export const listSavedFacilities=async(req:Request,res:Response)=>sendSuccess(res,await userService.listSavedFacilities(userId(req)));
export const addSavedFacility=async(req:Request,res:Response)=>{
  const fid=req.params.facilityId??(req.body as {facilityId?:string})?.facilityId;
  if(!fid)throw new Error('facilityId is required');
  sendSuccess(res,await userService.addSavedFacility(userId(req),String(fid)));
};
export const removeSavedFacility=async(req:Request,res:Response)=>sendSuccess(res,await userService.removeSavedFacility(userId(req),String(req.params.facilityId)));

export const listAvailableAmbulances = async (_req: Request, res: Response) => {
  const docs = await AmbulanceModel.find({
    accountStatus: 'ACTIVE',
    verificationStatus: 'VERIFIED',
    currentStatus: { $in: ['AVAILABLE', 'OFFER_PENDING', 'ASSIGNED', 'BUSY'] },
  })
    .sort({ currentStatus: 1, updatedAt: -1 })
    .limit(50)
    .lean();

  const items = docs.map((doc) => ({
    id: String(doc._id),
    vehicleNumber: doc.vehicleNumber,
    registrationNumber: doc.registrationNumber,
    ambulanceType: doc.ambulanceType,
    capabilities: doc.capabilities ?? [],
    currentStatus: doc.currentStatus,
    isAvailable: doc.currentStatus === 'AVAILABLE',
    ...(doc.serviceArea ? { serviceArea: doc.serviceArea } : {}),
    ...(typeof doc.currentLatitude === 'number' ? { latitude: doc.currentLatitude } : {}),
    ...(typeof doc.currentLongitude === 'number' ? { longitude: doc.currentLongitude } : {}),
    ...(doc.locationUpdatedAt ? { locationUpdatedAt: doc.locationUpdatedAt.toISOString() } : {}),
  }));

  sendSuccess(res, { items });
};
