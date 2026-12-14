import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cn } from "@/lib/utils";

export function Switch({ className, ...props }: BaseSwitch.Root.Props) {
  return (
    <BaseSwitch.Root
      className={state =>
        cn(
          "space-switch",
          typeof className === "function" ? className(state) : className,
        )
      }
      {...props}
    />
  );
}

export function SwitchThumb({ className, ...props }: BaseSwitch.Thumb.Props) {
  return (
    <BaseSwitch.Thumb
      className={state =>
        cn(
          "space-switch-thumb",
          typeof className === "function" ? className(state) : className,
        )
      }
      {...props}
    />
  );
}
