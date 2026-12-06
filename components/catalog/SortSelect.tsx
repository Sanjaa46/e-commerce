"use client";

/** Sort belongs to the filter form (form attribute) and applies on change. */
export function SortSelect({
  form,
  label,
  value,
  options,
}: {
  form: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="sort">
      <label htmlFor={`${form}-sort`} className="sort-label">
        {label}
      </label>
      <select
        id={`${form}-sort`}
        name="sort"
        form={form}
        className="select select-sm"
        defaultValue={value}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
