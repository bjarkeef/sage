import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getQueryClient } from "../../lib/query/client";
import { qk } from "../../lib/query/keys";
import { getCategoriesView, getDashboard, getGoal } from "../../lib/api";
import { HomeClient } from "./home-client";

export default async function HomePage() {
  const queryClient = getQueryClient();
  // The goal and the categories feed the first screen, so they come with it
  // rather than pushing the page around when they land. `prefetchQuery` never
  // throws: a card whose data failed asks again in the browser.
  await Promise.all([
    queryClient.prefetchQuery({ queryKey: qk.dashboard(), queryFn: () => getDashboard() }),
    queryClient.prefetchQuery({ queryKey: qk.goal(), queryFn: getGoal }),
    queryClient.prefetchQuery({
      queryKey: qk.categoriesView(null),
      queryFn: () => getCategoriesView(),
    }),
  ]);
  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <HomeClient />
    </HydrationBoundary>
  );
}
