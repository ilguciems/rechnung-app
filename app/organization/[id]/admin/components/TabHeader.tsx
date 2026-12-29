import type { ReactNode } from "react";

type TabHeaderProps = {
  title: string;
  description: string;
  /** Actions on the right of the heading, such as «Neue Vorlage». */
  children?: ReactNode;
};

/** Heading block at the top of an admin tab, shared by every tab. */
export function TabHeader({ title, description, children }: TabHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 className="text-2xl">{title}</h2>
        <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
          {description}
        </p>
      </div>
      {children}
    </div>
  );
}
