/* oxlint-disable react/only-export-components */
import { createRoot } from "react-dom/client";
import FormField from "../src/components/ui/FormField";
import Input from "../src/components/ui/Input";

function CityIcon(props) {
  return (
    <svg {...props} data-testid="city-icon" aria-hidden="true" viewBox="0 0 16 16">
      <path d="M2 2h12v12H2z" />
    </svg>
  );
}

function FormFieldHarness() {
  return (
    <main data-testid="form-field-harness">
      <FormField
        id="city"
        label="City"
        hint="Choose a city"
        error="City is required"
        required
      >
        <div>
          <CityIcon />
          <Input name="city" placeholder="City" />
        </div>
      </FormField>
      <FormField id="direct" label="Direct field" hint="Direct hint" required>
        <Input placeholder="Direct field" />
      </FormField>
      <FormField id="fragment" label="Fragment field" hint="Fragment hint" required>
        <>
          <span data-testid="fragment-decoration" aria-hidden="true">Decoration</span>
          <Input name="fragment" placeholder="Fragment field" />
        </>
      </FormField>
    </main>
  );
}

export function mountFormFieldHarness(target) {
  const root = createRoot(target);
  root.render(<FormFieldHarness />);
  return () => root.unmount();
}
