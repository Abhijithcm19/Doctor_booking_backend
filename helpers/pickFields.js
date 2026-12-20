// Copy only the allowed fields that are present in the source object
export const pickFields = (source, allowed) =>
  Object.fromEntries(
    allowed
      .filter((field) => source[field] !== undefined)
      .map((field) => [field, source[field]])
  );
