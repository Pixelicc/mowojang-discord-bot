const ProfileComponents = (data: { UUID?: string; username: string }) => {
  const identifier = data.UUID ?? data.username;
  return {
    type: 1,
    components: [
      {
        type: 2,
        style: 5,
        label: "NameMC",
        url: `https://namemc.com/profile/${encodeURIComponent(identifier)}`,
      },
      {
        type: 2,
        style: 5,
        label: "Laby",
        url: `https://laby.net/@${encodeURIComponent(identifier)}`,
      },
      {
        type: 2,
        style: 5,
        label: "Crafty",
        url: `https://crafty.gg/@${encodeURIComponent(identifier)}`,
      },
    ],
  };
};

const StatusComponents = (groups: string[], activeGroup: string) => ({
  type: 1,
  components: groups.map((group) => ({
    type: 2,
    style: group === activeGroup ? 1 : 2,
    label: group,
    custom_id: `status:${group}`,
  })),
});

export const COMPONENTS = {
  PROFILE: ProfileComponents,
  STATUS: StatusComponents,
};
