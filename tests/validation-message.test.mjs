import assert from "node:assert/strict";
import { test } from "node:test";
import { validationMessage } from "../src/lib/forms/validation-message.ts";

test("explains a missing value by the kind of field", () => {
  assert.equal(validationMessage({ validity: { valueMissing: true }, type: "text" }), "Vui lòng nhập thông tin này.");
  assert.equal(validationMessage({ validity: { valueMissing: true }, type: "select-one" }), "Vui lòng chọn một mục.");
  assert.equal(validationMessage({ validity: { valueMissing: true }, type: "checkbox" }), "Vui lòng đánh dấu ô này.");
});

test("names the limit that was broken", () => {
  assert.equal(validationMessage({ validity: { tooShort: true }, minLength: 10 }), "Cần ít nhất 10 ký tự.");
  assert.equal(validationMessage({ validity: { rangeUnderflow: true }, min: "1000" }), "Giá trị nhỏ nhất là 1000.");
  assert.equal(validationMessage({ validity: { typeMismatch: true }, type: "email" }), "Email chưa đúng định dạng.");
});

test("keeps a message the screen set itself", () => {
  assert.equal(validationMessage({ validity: { customError: true }, validationMessage: "Mã này đã dùng." }), "Mã này đã dùng.");
});
