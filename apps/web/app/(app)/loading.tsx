import { PageShell } from "@sage/ui";
import { HomePageSkeleton } from "../../components/skeletons";

export default function HomeLoading() {
  return (
    <PageShell animate={false}>
      <HomePageSkeleton />
    </PageShell>
  );
}
