import {
  type FieldError,
  type FieldErrors,
  type FieldValues,
  get,
  type Path,
  type UseFormRegister,
} from "react-hook-form";
import { Select, type SelectOption } from "./Select";

type SelectFieldProps<T extends FieldValues> = {
  name: Path<T>;
  label: string;
  className?: string;
  bgWhite?: boolean;
  register: UseFormRegister<T>;
  setValueAs?: (v: string | number | boolean) => number | boolean | null;
  /**
   * Fields whose validation depends on this one. A resolver only re-checks the
   * field that changed, so without this a cross-field error would stay until
   * the next submit.
   */
  deps?: Path<T>[];
  errors: FieldErrors<T>;
  options: SelectOption[];
};

export function SelectField<T extends FieldValues>({
  name,
  label,
  options,
  register,
  errors,
  setValueAs,
  deps,
  bgWhite = false,
  className = "",
}: SelectFieldProps<T>) {
  const errorMessage = (get(errors, name) as FieldError | undefined)?.message;

  return (
    <Select
      id={name}
      label={label}
      options={options}
      className={className}
      labelBg={bgWhite ? "bg-white dark:bg-gray-950" : undefined}
      errorMessage={errorMessage ?? ""}
      {...register(name, { setValueAs, deps })}
    />
  );
}
