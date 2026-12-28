export type LifecycleDates = {
  startedAt?: Date;
  completedAt?: Date | null;
};

export function buildLifecycleFieldsForCreate(status: string): LifecycleDates {
  const now = new Date();

  if (status === 'Done') {
    return { startedAt: now, completedAt: now };
  }

  if (status === 'In Progress') {
    return { startedAt: now, completedAt: null };
  }

  return {};
}

export function buildLifecycleFieldsForUpdate(
  status: string | undefined,
  existingTicket: { startedAt: Date | null; completedAt: Date | null }
): LifecycleDates {
  if (!status) {
    return {};
  }

  const now = new Date();

  if (status === 'Done') {
    return {
      startedAt: existingTicket.startedAt || now,
      completedAt: existingTicket.completedAt || now,
    };
  }

  if (status === 'In Progress') {
    return { startedAt: existingTicket.startedAt || now, completedAt: null };
  }

  return { completedAt: null };
}
