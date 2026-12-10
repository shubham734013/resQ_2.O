import { Schema, model, Types } from 'mongoose';
import { TRIP_STATUSES, type TripStatus } from '../types/ambulance.js';

export interface TripStatusHistoryEntry {
  status: TripStatus;
  changedAt: Date;
  actorId?: Types.ObjectId;
  actorRole: 'USER'|'HOSPITAL'|'AMBULANCE_DRIVER'|'ADMIN'|'SYSTEM';
  previousStatus?: TripStatus;
  reason?: string;
}

export interface TripDocument {
  emergencyRequestId:Types.ObjectId;
  providerId?:Types.ObjectId;
  ambulanceId:Types.ObjectId;
  driverId?:Types.ObjectId;
  destinationHospitalId:Types.ObjectId;
  divertedFromHospitalId?:Types.ObjectId;
  status:TripStatus;
  statusHistory:TripStatusHistoryEntry[];
  acceptedAt?:Date;
  arrivedAtPickupAt?:Date;
  patientPickedUpAt?:Date;
  arrivedAtHospitalAt?:Date;
  handoverPendingAt?:Date;
  handoverConfirmedAt?:Date;
  handoverConfirmedBy?:Types.ObjectId;
  handoverNotes?:string;
  receivingDepartment?:string;
  hospitalAcknowledgedAt?:Date;
  hospitalAcknowledgedBy?:Types.ObjectId;
  completedAt?:Date;
  pickupOtp?: string;
  pickupOtpVerified?: boolean;
  pickupOtpAttempts?: number;
  pickupOtpExpiresAt?: Date;
  pickupOverrideReason?: string;
  idempotencyKeys?: string[];
  createdAt:Date;
  updatedAt:Date;
}
const historySchema=new Schema<TripStatusHistoryEntry>({
  status:{type:String,enum:TRIP_STATUSES,required:true},
  changedAt:{type:Date,required:true},
  actorId:{type:Schema.Types.ObjectId},
  actorRole:{type:String,enum:['USER','HOSPITAL','AMBULANCE_DRIVER','ADMIN','SYSTEM'],required:true,default:'SYSTEM'},
  previousStatus:{type:String,enum:TRIP_STATUSES},
  reason:String,
},{_id:false});
const schema=new Schema<TripDocument>({
  emergencyRequestId:{type:Schema.Types.ObjectId,ref:'EmergencyRequest',required:true},
  providerId:{type:Schema.Types.ObjectId,ref:'AmbulanceProvider',required:false,index:true},
  ambulanceId:{type:Schema.Types.ObjectId,ref:'Ambulance',required:true,index:true},
  driverId:{type:Schema.Types.ObjectId,ref:'AmbulanceDriver',index:true},
  destinationHospitalId:{type:Schema.Types.ObjectId,ref:'Hospital',required:true,index:true},
  divertedFromHospitalId:{type:Schema.Types.ObjectId,ref:'Hospital'},
  status:{type:String,enum:TRIP_STATUSES,default:'ASSIGNED',index:true},
  statusHistory:{type:[historySchema],default:[]},
  acceptedAt:Date,arrivedAtPickupAt:Date,patientPickedUpAt:Date,arrivedAtHospitalAt:Date,
  handoverPendingAt:Date,handoverConfirmedAt:Date,handoverConfirmedBy:{type:Schema.Types.ObjectId},
  handoverNotes:String,receivingDepartment:String,
  hospitalAcknowledgedAt:Date,hospitalAcknowledgedBy:{type:Schema.Types.ObjectId},
  completedAt:Date,
  pickupOtp: String,
  pickupOtpVerified: { type: Boolean, default: false },
  pickupOtpAttempts: { type: Number, default: 0 },
  pickupOtpExpiresAt: Date,
  pickupOverrideReason: String,
  idempotencyKeys: { type: [String], default: [] },
},{timestamps:true});
schema.index({emergencyRequestId:1,createdAt:-1});
schema.index({providerId:1,status:1,createdAt:-1});
schema.index({driverId:1,status:1,createdAt:-1});
schema.index({ambulanceId:1,status:1,createdAt:-1});
export const TripModel=model<TripDocument>('Trip',schema);
