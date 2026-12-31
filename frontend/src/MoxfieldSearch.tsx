import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { HistoryInput } from "./HistoryInput";
import { usernameHistoryAtom, useInputHistory } from "./hooks/useInputHistory";
import { Field } from "./Field";
import { Form } from "./Form";
import { TabContainer } from "./TabContainer";

// Anything can be typed or pasted here, but links are never usernames
const isLink = (value: string) => value.includes("/");

export default function MoxfieldSearch() {
  const { userName } = useParams();
  const [value, setValue] = useState(userName ?? "");
  const navigate = useNavigate();
  const history = useInputHistory(usernameHistoryAtom);

  return (
    <TabContainer>
      <Form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!isLink(value)) history.add(value);
          await navigate(`/user/moxfield/${value}`);
        }}
        disabled={value.length < 3}
      >
        <Field>
          <HistoryInput
            autoCorrect="off"
            variant="homepage"
            name="moxfield-username"
            placeholder="moxfield username"
            onValueChange={(v) => setValue(v.trim())}
            value={value}
            history={history.items.filter((item) => !isLink(item))}
            onRemove={history.remove}
            onClear={history.clear}
          />
        </Field>
      </Form>
    </TabContainer>
  );
}
