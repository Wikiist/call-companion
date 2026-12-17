export const useAuthActions = () => ({
  signIn: async () => {},
  signOut: async () => {
    localStorage.removeItem("cc-demo-db");
    location.reload();
  },
});
