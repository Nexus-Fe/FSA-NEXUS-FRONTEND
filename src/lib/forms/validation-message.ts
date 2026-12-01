export type FieldLike = {
  validity: Partial<ValidityState>;
  type?: string;
  min?: string;
  max?: string;
  minLength?: number;
  maxLength?: number;
  validationMessage?: string;
};

/** The Vietnamese wording for a field the browser rejected. A message set with setCustomValidity wins. */
export function validationMessage(field: FieldLike): string {
  const { validity } = field;
  if (validity.customError) return field.validationMessage || "Giá trị chưa hợp lệ.";
  if (validity.valueMissing) {
    if (field.type === "checkbox") return "Vui lòng đánh dấu ô này.";
    if (field.type === "radio" || field.type === "select-one") return "Vui lòng chọn một mục.";
    if (field.type === "file") return "Vui lòng chọn tệp.";
    return "Vui lòng nhập thông tin này.";
  }
  if (validity.typeMismatch) {
    if (field.type === "email") return "Email chưa đúng định dạng.";
    if (field.type === "url") return "Đường dẫn chưa đúng định dạng.";
    return "Giá trị chưa đúng định dạng.";
  }
  if (validity.tooShort) return `Cần ít nhất ${field.minLength} ký tự.`;
  if (validity.tooLong) return `Tối đa ${field.maxLength} ký tự.`;
  if (validity.rangeUnderflow) return `Giá trị nhỏ nhất là ${field.min}.`;
  if (validity.rangeOverflow) return `Giá trị lớn nhất là ${field.max}.`;
  if (validity.stepMismatch) return "Giá trị chưa đúng bước nhập cho phép.";
  if (validity.patternMismatch) return "Giá trị chưa đúng định dạng.";
  return "Giá trị chưa hợp lệ.";
}
