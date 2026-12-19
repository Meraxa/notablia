import { FEED_FILE_TYPES } from "@/lib/sources";
import { FileButton } from "./file-button";

export default { title: "UI / File button" };

export const Default = () => (
  <FileButton accept={FEED_FILE_TYPES} onFile={() => {}}>
    Choose a file
  </FileButton>
);

export const Disabled = () => (
  <FileButton accept={FEED_FILE_TYPES} onFile={() => {}} disabled>
    Choose a file
  </FileButton>
);
