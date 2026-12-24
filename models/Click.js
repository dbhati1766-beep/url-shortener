import mongoose from "mongoose";

const clickSchema = new mongoose.Schema({
  urlId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Url",
    required: true,
    index: true,
  },
  timestamp: {
    type: Date,
    default: Date.now,
  },
  referrer: {
    type: String,
    default: "",
  },
  userAgent: {
    type: String,
    default: "",
  },
});

const Click = mongoose.model("Click", clickSchema);

export default Click;
