import React, { FC } from "react";
import Modal from "../components/ui/Modal";

type Props = {
  open: boolean;
  setOpen: (open: boolean) => void;
  activeItem: any;
  component: any;
  setRoute?: (route: string) => void;
  refetch?: any;
};

const CustomModal: FC<Props> = ({ open, setOpen, setRoute, component: Component, refetch }) => {
  return (
    <Modal open={open} onClose={() => setOpen(false)} maxWidth="md">
      <Component setOpen={setOpen} setRoute={setRoute} refetch={refetch} />
    </Modal>
  );
};

export default CustomModal;
