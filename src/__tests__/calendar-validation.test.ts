import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { validateOwnerShip } from "../lib/calendar-validation";


describe("calendar-validation", ()=>{
    test("Return 404 when task does not exist", ()=>{
        const result =  validateOwnerShip(null, "user123", 'Task')
        assert.equal(result?.status, 404);
    })
    test("Returns 404 when note does not exist", () => {

        const result =  validateOwnerShip(null, "user123", 'Note')
        assert.equal(result?.status, 404);
    })
    test("Returns 403 when task belongs to another user", () => {
    const task = {
        userId: "user456"
    };

    const result = validateOwnerShip(task , "user123", 'Task')
    assert.equal(result?.status, 403)
});
    test("Returns 403 when note belongs to another user", () => {
    const note = {
        userId: "user456"
    };

    const result = validateOwnerShip(note , "user123", 'Note')
    assert.equal(result?.status, 403)
});
test("Returns null when task belongs to authenticated user", () => {
const task = {
    userId: "user123"
};
const result = validateOwnerShip(task, "user123", "Task");
assert.equal(result, null);
});
test("Returns null when note belongs to authenticated user", () => {
const note = {
    userId: "user123"
};
const result = validateOwnerShip(note, "user123", "Note");
assert.equal(result, null);
});
})