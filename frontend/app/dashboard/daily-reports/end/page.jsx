import EndDayPage from "./_components/EndDayPage";

export const metadata = { title: "End your day · Workiya" };

// ?id= picks the work day; without it, today's day.
export default async function Page({ searchParams }) {
  const { id } = await searchParams;
  const dayId = Number(Array.isArray(id) ? id[0] : id) || null;
  return <EndDayPage id={dayId} />;
}
