import { useNavigate, useParams } from "react-router";
import { Field } from "./Field";
import { Form } from "./Form";
import { TabContainer } from "./TabContainer";
import { HistoryInput } from "./HistoryInput";
import { deckUrlHistoryAtom, useInputHistory } from "./hooks/useInputHistory";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { parseDeckUrl } from "./services";
import { deckUrlSource } from "./util/deckUrl";
import { DeckSiteIcon } from "./components/DeckSiteIcon";
import { AxiosError } from "axios";

export function PasteDeckUrl() {
  const { deckUrl } = useParams<{ deckUrl: string }>();
  const [value, setValue] = useState(deckUrl ?? "");
  const [submittedUrl, setSubmittedUrl] = useState<string | null>(null);
  const submitted = submittedUrl !== null;
  let navigate = useNavigate();
  const history = useInputHistory(deckUrlHistoryAtom);
  const { data, error } = useQuery<DeckData, AxiosError>({
    queryKey: ["deck-url", submittedUrl],
    queryFn: async () => {
      return await parseDeckUrl(submittedUrl!);
    },
    enabled: submitted,
  });
  useEffect(
    function redirectOnDeckData() {
      if (!data) return;
      if (submittedUrl) history.add(submittedUrl);
      setSubmittedUrl(null);
      navigate(`/deck/${data.source}/${data.id}`, { replace: true });
    },
    [data],
  );
  return (
    <TabContainer>
      <Form
        onSubmit={(e) => {
          e.preventDefault();
          setSubmittedUrl(value);
        }}
        disabled={value.length < 5 || submitted}
        loading={submitted}
      >
        <Field>
          <HistoryInput
            variant="homepage"
            name="deck-url"
            type="text"
            placeholder="moxfield, archidekt, or mtggoldfish deck url"
            onValueChange={(v) => {
              setValue(v);
              if (submitted) setSubmittedUrl(null);
            }}
            value={value}
            icon={<DeckSiteIcon source={deckUrlSource(value)} />}
            history={history.items}
            onRemove={history.remove}
            onClear={history.clear}
          />
          <p className="text-sm text-red-100">
            {((error as AxiosError)?.response?.data as { detail?: string })
              ?.detail ?? error?.message}
          </p>
        </Field>
      </Form>
    </TabContainer>
  );
}
