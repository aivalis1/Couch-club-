import { useEffect, useState } from 'react';

import { FocusButton } from './FocusButton';

/**
 * A delete button that asks for a second press within a few seconds,
 * instead of a pop-up (which TV remotes and the web handle poorly).
 */
export function ConfirmButton({ label, confirmLabel, onConfirm, busy }: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  busy?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);

  return (
    <FocusButton
      label={armed ? confirmLabel : label}
      size="small"
      variant="danger"
      busy={busy}
      onPress={() => {
        if (armed) {
          setArmed(false);
          onConfirm();
        } else {
          setArmed(true);
        }
      }}
    />
  );
}
