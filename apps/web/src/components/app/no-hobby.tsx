import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Dawn, Hot } from "@/components/app/page";
import { Button } from "@/components/ui/button";
import { translate } from "@/lib/i18n";

/** Nothing to show yet: the same first question everywhere, instead of an empty list or an empty calendar. */
export function NoHobby({ lang }: { lang: string }) {
  const tr = (s: string) => translate(s, lang);
  return (
    <>
      <Dawn />
      <section className="mx-auto max-w-3xl py-14 text-center sm:py-20">
        <h1 className="display text-balance">
          {tr("What do you want to")} <Hot>{tr("learn?")}</Hot>
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-[18px] leading-relaxed text-muted">{tr("Three short questions, and your first week is planned.")}</p>
        <Button asChild className="mt-8" variant="accent" size="xl">
          <Link href="/new" data-guide="new-goal">
            {tr("Build my plan")} <ArrowRight />
          </Link>
        </Button>
      </section>
    </>
  );
}
