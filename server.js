const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcrypt");

const app = express();

app.use(cors());
app.use(express.json());

"scripts": {
  "start": "node server.js"
}






const PORT = process.env.PORT || 5000;

app.listen(PORT, () => console.log("Server running on port " + PORT));

// ─────────────────────────────────────────
// MongoDB Connection
// ─────────────────────────────────────────
mongoose.connect("mongodb://admin:project123@ac-6tiaipw-shard-00-00.xmu8ukv.mongodb.net:27017,ac-6tiaipw-shard-00-01.xmu8ukv.mongodb.net:27017,ac-6tiaipw-shard-00-02.xmu8ukv.mongodb.net:27017/mindbloom?ssl=true&replicaSet=atlas-uxrhcj-shard-0&authSource=admin&retryWrites=true&w=majority")
  .then(() => console.log("MongoDB Connected ✅"))
  .catch(err => console.log("Mongo Error ❌:", err));


// ─────────────────────────────────────────
// SCHEMAS
// ─────────────────────────────────────────

const userSchema = new mongoose.Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true, trim: true },
  password: String  // stored as bcrypt hash
});

const User = mongoose.model("User", userSchema);

const moodSchema = new mongoose.Schema({
  email: { type: String, lowercase: true, trim: true },
  mood: String,
  trigger: String,
  notes: String,
  timestamp: { type: Date, default: Date.now }
});

const Mood = mongoose.model("Mood", moodSchema);

const journalSchema = new mongoose.Schema({
  email: { type: String, lowercase: true, trim: true },
  text: String,
  date: String,
  timestamp: { type: Date, default: Date.now }
});

const Journal = mongoose.model("Journal", journalSchema);


// ─────────────────────────────────────────
// AUTH ROUTES
// ─────────────────────────────────────────

// Register
app.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.json({ success: false, message: "User already exists" });
    }

    // Hash password before saving
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({ name, email: normalizedEmail, password: hashedPassword });
    await user.save();

    res.json({ success: true, message: "Registered successfully", email: normalizedEmail });
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "Error registering user" });
  }
});

// Login
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.json({ success: false, message: "Invalid credentials" });
    }

    // Support both plain-text legacy passwords and hashed passwords
    let passwordMatch = false;
    if (user.password.startsWith("$2b$") || user.password.startsWith("$2a$")) {
      // bcrypt hash
      passwordMatch = await bcrypt.compare(password, user.password);
    } else {
      // legacy plain text (migrate on next login)
      passwordMatch = user.password === password;
      if (passwordMatch) {
        // Migrate to hashed password
        user.password = await bcrypt.hash(password, 10);
        await user.save();
      }
    }

    if (passwordMatch) {
      res.json({ success: true, email: user.email, name: user.name });
    } else {
      res.json({ success: false, message: "Invalid credentials" });
    }
  } catch (err) {
    console.error(err);
    res.json({ success: false, message: "Server error" });
  }
});


// ─────────────────────────────────────────
// MOOD ROUTES
// ─────────────────────────────────────────

// Add Mood
app.post("/addMood", async (req, res) => {
  try {
    const { email, mood, trigger, notes } = req.body;
    if (!email || !mood) return res.json({ success: false, message: "Missing fields" });

    const newMood = new Mood({ email: email.toLowerCase().trim(), mood, trigger, notes });
    await newMood.save();
    res.json({ success: true, id: newMood._id });
  } catch (err) {
    console.error(err);
    res.json({ success: false });
  }
});

// Get Moods (newest first)
app.get("/getMoods/:email", async (req, res) => {
  try {
    const moods = await Mood.find({ email: req.params.email.toLowerCase().trim() })
      .sort({ timestamp: -1 });
    res.json(moods);
  } catch (err) {
    console.error(err);
    res.json([]);
  }
});

// Delete Mood by MongoDB _id
app.delete("/deleteMood/:id", async (req, res) => {
  try {
    await Mood.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.json({ success: false });
  }
});


// ─────────────────────────────────────────
// JOURNAL ROUTES
// ─────────────────────────────────────────

// Add Journal
app.post("/addJournal", async (req, res) => {
  try {
    const { email, text, date } = req.body;
    if (!email || !text) return res.json({ success: false, message: "Missing fields" });

    const newJournal = new Journal({
      email: email.toLowerCase().trim(),
      text,
      date: date || new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })
    });
    await newJournal.save();
    res.json({ success: true, id: newJournal._id });
  } catch (err) {
    console.error(err);
    res.json({ success: false });
  }
});

// Get Journals (newest first)
app.get("/getJournals/:email", async (req, res) => {
  try {
    const journals = await Journal.find({ email: req.params.email.toLowerCase().trim() })
      .sort({ timestamp: -1 });
    res.json(journals);
  } catch (err) {
    console.error(err);
    res.json([]);
  }
});

// Delete Journal by MongoDB _id
app.delete("/deleteJournal/:id", async (req, res) => {
  try {
    await Journal.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.json({ success: false });
  }
});

// ─────────────────────────────────────────
// Clear all data for a user
// ─────────────────────────────────────────
app.delete("/clearData/:email", async (req, res) => {
  try {
    const email = req.params.email.toLowerCase().trim();
    await Mood.deleteMany({ email });
    await Journal.deleteMany({ email });
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.json({ success: false });
  }
});

// ─────────────────────────────────────────
// Stats for a user
// ─────────────────────────────────────────
app.get("/getStats/:email", async (req, res) => {
  try {
    const email = req.params.email.toLowerCase().trim();
    const moods = await Mood.find({ email }).sort({ timestamp: 1 });
    const journals = await Journal.find({ email }).sort({ timestamp: 1 });

    // Most common mood
    const moodCounts = {};
    moods.forEach(m => { moodCounts[m.mood] = (moodCounts[m.mood] || 0) + 1; });
    const commonMood = Object.keys(moodCounts).length
      ? Object.keys(moodCounts).reduce((a, b) => moodCounts[a] > moodCounts[b] ? a : b)
      : null;

    // Journal streak
    let streak = 0;
    if (journals.length > 0) {
      streak = 1;
      for (let i = journals.length - 1; i > 0; i--) {
        const d1 = new Date(journals[i].timestamp);
        const d2 = new Date(journals[i - 1].timestamp);
        d1.setHours(0, 0, 0, 0);
        d2.setHours(0, 0, 0, 0);
        const diffDays = (d1 - d2) / (1000 * 60 * 60 * 24);
        if (diffDays === 1) streak++;
        else break;
      }
    }

    res.json({
      totalMoods: moods.length,
      totalJournals: journals.length,
      streak,
      commonMood
    });
  } catch (err) {
    console.error(err);
    res.json({ totalMoods: 0, totalJournals: 0, streak: 0, commonMood: null });
  }
});


// ─────────────────────────────────────────
// Health check
// ─────────────────────────────────────────
app.get("/", (req, res) => res.send("MindBloom server is running 🚀"));

app.listen(5000, () => console.log("Server running on port 5000"));
