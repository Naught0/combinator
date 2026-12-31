import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorDetail } from "@/services/api";
import { queryKeys } from "@/services/queryKeys";
import {
  getSavedUsers,
  removeSavedUser,
  saveUser,
} from "@/services/savedUsers";
import { useMe } from "./useMe";

export function useSavedUsers() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: queryKeys.savedUsers,
    queryFn: getSavedUsers,
    enabled: !!me,
    staleTime: 0,
  });
}

export function useSaveUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveUser,
    onSuccess: (_, name) => {
      toast.success(`Saved ${name}`);
      return queryClient.invalidateQueries({ queryKey: queryKeys.savedUsers });
    },
    onError: (e) => toast.error(errorDetail(e, "Couldn't save this person")),
  });
}

export function useRemoveSavedUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: removeSavedUser,
    onSuccess: (_, name) => {
      toast.success(`Removed ${name} from Saved`);
      return queryClient.invalidateQueries({ queryKey: queryKeys.savedUsers });
    },
    onError: () => toast.error("Couldn't remove this person"),
  });
}
