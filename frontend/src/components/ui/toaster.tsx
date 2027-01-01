import { Toaster as Sonner } from "sonner";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleCheck,
  faCircleExclamation,
  faCircleInfo,
  faTriangleExclamation,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import "@/style/toaster.css";

const icons = {
  success: <FontAwesomeIcon icon={faCircleCheck} />,
  info: <FontAwesomeIcon icon={faCircleInfo} />,
  warning: <FontAwesomeIcon icon={faTriangleExclamation} />,
  error: <FontAwesomeIcon icon={faCircleExclamation} />,
  close: <FontAwesomeIcon icon={faXmark} />,
};

/** Where toasts show up. Their look lives in style/toaster.css. */
export const Toaster = () => (
  <Sonner
    theme="dark"
    position="top-center"
    className="app-toaster"
    icons={icons}
    closeButton
  />
);
