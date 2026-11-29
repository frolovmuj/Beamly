import { makeAutoObservable } from 'mobx';

class MeetingStageStore {
  open = false;

  constructor() {
    makeAutoObservable(this);
  }

  setOpen(open: boolean) {
    this.open = open;
  }
}

export const meetingStageStore = new MeetingStageStore();