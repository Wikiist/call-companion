import "./controls.css";
import { cn } from "@/lib/utils";

export function buttonClasses(className?: string): string {
  return cn(
    "space-button focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-50",
    !className
      ?.split(/\s+/)
      .some(name =>
        /^space-button-(primary|secondary|outline|quiet|destructive)$/.test(
          name,
        ),
      ) && "space-button-primary",
    className,
  );
}

export function Button({
  className,
  type = "button",
  ...props
}: React.ComponentProps<"button">) {
  return <button type={type} className={buttonClasses(className)} {...props} />;
}
