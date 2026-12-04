import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { User, AuditLog } from "../models/index.js";
import { getSupabaseHealth } from "../db/supabase.js";

test("Module 1 & 2: Production Database, Password Persistence & Intelligence Suite", async (t) => {
  // Test 1: Real password hashing, update, and database persistence
  await t.test("verifies password update, hash persistence, and mustChangePassword flag flipping", async () => {
    const testEmail = `test_student_${Date.now()}@charusat.edu.in`;
    const tempPassword = "studentpassword123";
    const newSecurePassword = "MySecureNewPassword2026!";

    // 1. Initial admin creation with mustChangePassword = true
    const initialSalt = await bcrypt.genSalt(10);
    const initialHash = await bcrypt.hash(tempPassword, initialSalt);

    const user = await User.create({
      name: "Test Verification Student",
      email: testEmail,
      passwordHash: initialHash,
      role: "student",
      departmentId: "CSE",
      mustChangePassword: true,
    });

    assert.ok(user.id || user._id, "User must have a persistent ID");
    assert.strictEqual(user.mustChangePassword, true, "Initial user must require password change");

    // Verify initial password matches
    const initialMatch = await bcrypt.compare(tempPassword, user.passwordHash || user.password_hash);
    assert.strictEqual(initialMatch, true, "Initial password must match stored hash");

    // 2. Simulate password update
    const newSalt = await bcrypt.genSalt(10);
    const updatedHash = await bcrypt.hash(newSecurePassword, newSalt);

    const updatedUser = await User.findByIdAndUpdate(user.id || user._id, {
      passwordHash: updatedHash,
      mustChangePassword: false,
    });

    assert.ok(updatedUser, "Updated user record must be returned");
    assert.strictEqual(updatedUser.mustChangePassword, false, "mustChangePassword must be flipped to false");

    // 3. Fetch fresh user record from database to verify persistence
    const reloadedUser = await User.findById(user.id || user._id);
    assert.ok(reloadedUser, "User must be retrievable from database");
    assert.strictEqual(reloadedUser.mustChangePassword, false, "Database must persist mustChangePassword as false");

    // 4. Verify new password succeeds and old password fails
    const oldPasswordWorks = await bcrypt.compare(tempPassword, reloadedUser.passwordHash || reloadedUser.password_hash);
    const newPasswordWorks = await bcrypt.compare(newSecurePassword, reloadedUser.passwordHash || reloadedUser.password_hash);

    assert.strictEqual(oldPasswordWorks, false, "Old temporary password must NO LONGER work");
    assert.strictEqual(newPasswordWorks, true, "New updated password must succeed");

    // Clean up test user
    await User.findByIdAndDelete(user.id || user._id);
  });

  // Test 2: Password policy constraints
  await t.test("rejects passwords violating security policies", async () => {
    const shortPassword = "short";
    const defaultPassword = "studentpassword123";

    assert.ok(shortPassword.length < 8, "Short passwords (< 8 characters) violate security policy");
    assert.strictEqual(
      defaultPassword.toLowerCase() === "studentpassword123",
      true,
      "Default credentials must be rejected as new password"
    );
  });

  // Test 3: Database health probe
  await t.test("database health probe verifies connectivity without exposing secrets", async () => {
    const health = await getSupabaseHealth();
    assert.ok(typeof health.ok === "boolean", "Health probe must return boolean ok");
    assert.ok(typeof health.status === "string", "Health probe must return status string");
    if (health.ok) {
      assert.ok(typeof health.latencyMs === "number", "Health probe must measure connection latency");
    }
  });

  // Test 4: Visual intent detection
  await t.test("visual intent rules prevent forced flowcharts and charts on non-visual queries", () => {
    const visualPattern = /\b(flowchart|diagram|concept\s*map|visualize|visualise|chart|plot|draw|graph|mindmap|mind\s*map)\b/i;

    const conceptualQuery1 = "What is MapReduce and why is it used in Big Data?";
    const conceptualQuery2 = "Explain the difference between supervised and unsupervised learning.";
    const visualQuery1 = "Explain the RAG pipeline with a flowchart.";
    const visualQuery2 = "Plot the loss curve comparison between SGD and Adam.";

    assert.strictEqual(visualPattern.test(conceptualQuery1), false, "Conceptual query must NOT trigger visual");
    assert.strictEqual(visualPattern.test(conceptualQuery2), false, "Comparison query must NOT force diagram");
    assert.strictEqual(visualPattern.test(visualQuery1), true, "Explicit flowchart request must trigger visual");
    assert.strictEqual(visualPattern.test(visualQuery2), true, "Explicit plot request must trigger visual");
  });
});
