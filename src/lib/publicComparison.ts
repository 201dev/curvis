type ComparisonBatch = {
  kitchenId: string
  kitchenName: string
  serviceDate: string
  schoolSamples: readonly { schoolId: string; schoolName: string }[]
}

export function getPublicComparison<T extends ComparisonBatch>(
  batches: readonly T[],
  selection: { kitchen: string; school: string | null; date: string },
) {
  const kitchens = new Map(batches.map((batch) => [batch.kitchenId, batch.kitchenName]))
  const kitchen = kitchens.has(selection.kitchen)
    ? selection.kitchen
    : (batches.find((batch) => batch.schoolSamples.length > 0)?.kitchenId
      ?? kitchens.keys().next().value
      ?? '')
  const kitchenBatches = batches.filter((batch) => batch.kitchenId === kitchen)
  const schools = new Map(
    kitchenBatches.flatMap((batch) =>
      batch.schoolSamples.map((sample) => [sample.schoolId, sample.schoolName] as const),
    ),
  )
  const school =
    selection.school !== null && (selection.school === '' || schools.has(selection.school))
      ? selection.school
      : (schools.keys().next().value ?? '')
  const schoolBatches = school
    ? kitchenBatches.filter((batch) => batch.schoolSamples.some((sample) => sample.schoolId === school))
    : kitchenBatches
  const dates = [...new Set(schoolBatches.map((batch) => batch.serviceDate))].sort().reverse()
  const date = dates.includes(selection.date) ? selection.date : (dates[0] ?? '')

  return {
    kitchens,
    schools,
    dates,
    kitchen,
    school,
    date,
    batches: schoolBatches.filter((batch) => batch.serviceDate === date),
  }
}
