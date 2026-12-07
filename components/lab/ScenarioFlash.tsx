import { getTranslations } from "next-intl/server";

/** The line a scenario leaves after it ran (`?done=` from /api/lab/scenarios). */
export async function ScenarioFlash({ done }: { done: string | undefined }) {
  if (!done || !/^[a-z0-9-]{1,40}$/.test(done)) return null;
  const t = await getTranslations("lab.scenarios.done");
  const tHelp = await getTranslations("help");
  const tFeeds = await getTranslations("lab.feeds.breaks");
  const page = (topic: string) => (tHelp.has(`topicNames.${topic}`) ? tHelp(`topicNames.${topic}`) : topic);
  let text: string;
  if (done.startsWith("retire-")) text = t("retire", { page: page(done.slice(7)) });
  else if (done.startsWith("restore-")) text = t("restore", { page: page(done.slice(8)) });
  else if (done === "feed-fixed") text = t("feedFixed");
  else if (done.startsWith("feed-"))
    text = t("feed", { mode: tFeeds.has(done.slice(5)) ? tFeeds(done.slice(5)) : done.slice(5) });
  else text = t.has(done) ? t(done) : t("generic");
  return (
    <p className="lab-flash" role="status" data-testid="scenario-done" data-done={done}>
      {text}
    </p>
  );
}
