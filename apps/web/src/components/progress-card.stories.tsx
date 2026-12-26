import { ProgressCard } from "./progress-card";

export default { title: "Components / Progress card" };

function story(state: { preparing?: boolean; failed?: boolean }) {
  return () => (
    <div className="max-w-md">
      <ProgressCard
        preparing={state.preparing ?? false}
        failed={state.failed ?? false}
        onDownload={() => {}}
      />
    </div>
  );
}

/** The user can save their progress as a file (PROG-1). */
export const Default = story({});

/** The file is being made (PROG-1). */
export const Preparing = story({ preparing: true });

/** The file couldn't be made (PROG-1). */
export const Failed = story({ failed: true });
