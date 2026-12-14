import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User } from "../models.js";
import { check, field } from "../services/rules.js";
const profile = ({ _id, name, email, isOwner }) => ({
  _id,
  name,
  email,
  isOwner,
});
export const credentials = (mode) => async (req, res) => {
  const { password } = req.body,
    email = field(req.body.email, 254).toLowerCase();
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Enter a valid email");
  check(
    typeof password === "string" &&
      password.length >= 8 &&
      Buffer.byteLength(password) <= 72,
    "Use at least 8 characters and at most 72 bytes",
  );
  let user;
  if (mode === "register") {
    const name = field(req.body.name, 80);
    check(
      /\p{L}/u.test(name) && !/\p{N}/u.test(name),
      "Enter a name with letters and no numbers.",
    );
    try {
      user = await User.create({
        name,
        email,
        passwordHash: await bcrypt.hash(password, 11),
      });
    } catch (e) {
      check(e.code !== 11000, "Email already registered", 409, "EMAIL_TAKEN");
      throw e;
    }
  } else {
    user = await User.findOne({ email }).select("+passwordHash");
    check(
      user && (await bcrypt.compare(password, user.passwordHash)),
      "Invalid email or password",
      401,
      "CREDENTIALS",
    );
  }
  res.json({
    user: profile(user),
    token: jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || "1d",
    }),
  });
};
export const me = (req, res) => res.json(profile(req.user));
export async function becomeOwner(req, res) {
  req.user.isOwner = true;
  await req.user.save();
  res.json(profile(req.user));
}
