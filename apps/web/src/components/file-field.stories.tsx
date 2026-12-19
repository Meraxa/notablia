import { FEED_FILE_TYPES } from "@/lib/sources";
import { FileField } from "./file-field";

export default { title: "Components / File field" };

const hint = "A learn.json file that your agent wrote, for example Claude on your phone.";

export const WithHint = () => (
  <div className="max-w-sm">
    <FileField label="Choose a file" hint={hint} accept={FEED_FILE_TYPES} onFile={() => {}} />
  </div>
);

export const WithError = () => (
  <div className="max-w-sm">
    <FileField
      label="Choose a file"
      hint={hint}
      accept={FEED_FILE_TYPES}
      onFile={() => {}}
      error="This feed has errors, so notablia can't add it. items[3].term is missing."
    />
  </div>
);

export const Disabled = () => (
  <div className="max-w-sm">
    <FileField
      label="Choose a file"
      hint={hint}
      accept={FEED_FILE_TYPES}
      onFile={() => {}}
      disabled
    />
  </div>
);
