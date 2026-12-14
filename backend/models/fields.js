import mongoose from "mongoose";
import { timePattern } from "../services/rules.js";
const { Schema } = mongoose;
const required = (type) => ({ type, required: true });
const string = required(String);
const ref = (model) => ({
  ...required(Schema.Types.ObjectId),
  ref: model,
  immutable: true,
});


const money = {
  ...required(Number),
  min: 1,
  validate: Number.isSafeInteger,
  immutable: true,
};
const location = {
  name: string,
  address: string,
  latitude: { ...required(Number), min: -90, max: 90 },
  longitude: { ...required(Number), min: -180, max: 180 },
};
const time = { ...string, match: timePattern };
const options = { timestamps: true, versionKey: false };
export {required,string,ref,money,location,time,options}
