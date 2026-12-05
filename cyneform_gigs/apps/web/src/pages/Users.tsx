import type { CreateUserInput, UserPage, UserSummary } from "@cyneform/types";
import { CreateUserSchema } from "@cyneform/validators";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router";
import { UserAvatar } from "../components/Avatar";
import { StatusPill } from "../components/StatusPill";
import { Alert, Badge, Button, Card, Field, PageHeader, SelectField } from "../components/ui";
import { ApiError, api, messageOf } from "../lib/api";
import { useAuth } from "../lib/auth";
import { readForm } from "../lib/form";

function CreateUserForm({ onDone }: { onDone: () => void }) {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});

  const create = useMutation({
    mutationFn: (input: CreateUserInput) =>
      api<UserSummary>("/users", { method: "POST", body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      onDone();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
    },
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const result = readForm(e.currentTarget, CreateUserSchema);
    if (result.ok === false) return setErrors(result.errors);
    setErrors({});
    create.mutate(result.data);
  }

  return (
    <Card className="mb-6">
      <h2 className="mb-4 font-semibold">Add a user</h2>
      <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        {create.error && !(create.error instanceof ApiError && create.error.fields) && (
          <div className="sm:col-span-2">
            <Alert tone="error">{messageOf(create.error)}</Alert>
          </div>
        )}
        <Field label="Full name" name="fullName" error={errors.fullName} />
        <SelectField label="Role" name="role" defaultValue="bdp" error={errors.role}>
          <option value="bdp">BDP</option>
          {can("users.manage_admins") && <option value="admin">Admin</option>}
        </SelectField>
        <Field
          label="Business email"
          name="businessEmail"
          type="email"
          error={errors.businessEmail}
          hint="Used to sign in"
        />
        <Field
          label="Personal email"
          name="personalEmail"
          type="email"
          error={errors.personalEmail}
          hint="Receives the invite and sign-in codes"
        />
        <Field label="Phone" name="phone" placeholder="+254712345678" error={errors.phone} />
        <Field label="Location" name="location" error={errors.location} />
        <Field
          label="ID number"
          name="idNumber"
          error={errors.idNumber}
          hint="National ID, stored encrypted"
        />
        <div className="flex gap-2 sm:col-span-2">
          <Button type="submit" disabled={create.isPending}>
            {create.isPending ? "Creating…" : "Create and send invite"}
          </Button>
          <Button variant="secondary" onClick={onDone}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}

export function Users() {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["users", page, search],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
      });
      if (search) params.set("search", search);
      return api<UserPage>(`/users?${params}`);
    },
    placeholderData: keepPreviousData,
  });

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <PageHeader
        title="Users"
        action={
          can("users.create") && !adding ? (
            <Button onClick={() => setAdding(true)}>Add user</Button>
          ) : undefined
        }
      />
      {adding && <CreateUserForm onDone={() => setAdding(false)} />}

      <Card className="p-0">
        <form
          className="border-b border-border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearch(String(new FormData(e.currentTarget).get("q") ?? "").trim());
          }}
        >
          <input
            name="q"
            placeholder="Search by name and press Enter"
            className="h-9 w-full max-w-sm rounded-lg border border-input bg-muted/40 px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:outline-none"
          />
        </form>

        {error && (
          <div className="p-4">
            <Alert tone="error">{messageOf(error)}</Alert>
          </div>
        )}
        {isLoading && (
          <p role="status" className="p-4 text-sm text-muted-foreground">
            Loading users…
          </p>
        )}

        {data && (
          <>
            <ul className="divide-y divide-border lg:hidden">
              {data.items.map((u) => (
                <li key={u.id} className="flex min-w-0 items-start gap-3 p-4">
                  <UserAvatar name={u.fullName} size="sm" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="min-w-0">
                      <Link
                        to={`/users/${u.id}`}
                        className="break-words font-medium text-primary hover:underline"
                      >
                        {u.fullName}
                      </Link>
                      <p className="break-all text-xs text-muted-foreground">{u.businessEmail}</p>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                      <div className="min-w-0">
                        <dt className="text-muted-foreground">Contractor ID</dt>
                        <dd className="break-all font-mono">{u.contractorNumber}</dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Role</dt>
                        <dd className="mt-0.5">
                          <Badge value={u.role} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Status</dt>
                        <dd className="mt-0.5">
                          <StatusPill value={u.passwordSet ? u.status : "pending"} />
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Last sign-in</dt>
                        <dd className="break-words">
                          {u.lastLoginAt
                            ? new Date(u.lastLoginAt).toLocaleString("en-KE", {
                                timeZone: "Africa/Nairobi",
                                dateStyle: "medium",
                                timeStyle: "short",
                              })
                            : "Never"}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </li>
              ))}
              {data.items.length === 0 && (
                <li className="p-6 text-center text-sm text-muted-foreground">No users found.</li>
              )}
            </ul>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[700px] text-left text-sm">
                <thead className="border-b border-border text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Name
                    </th>
                    <th scope="col" className="px-4 py-3">
                      ID
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Role
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Last sign-in
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.items.map((u) => (
                    <tr key={u.id} className="transition-colors hover:bg-muted/60">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <UserAvatar name={u.fullName} size="sm" />
                          <div className="min-w-0">
                            <Link
                              to={`/users/${u.id}`}
                              className="font-medium text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {u.fullName}
                            </Link>
                            <p className="flex items-center gap-1 text-xs text-muted-foreground">
                              <Mail className="size-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{u.businessEmail}</span>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums">
                        {u.contractorNumber}
                      </td>
                      <td className="px-4 py-3">
                        <Badge value={u.role} />
                      </td>
                      <td className="px-4 py-3">
                        <StatusPill value={u.passwordSet ? u.status : "pending"} />
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {u.lastLoginAt
                          ? new Date(u.lastLoginAt).toLocaleString("en-KE", {
                              timeZone: "Africa/Nairobi",
                              dateStyle: "medium",
                              timeStyle: "short",
                            })
                          : "Never"}
                      </td>
                    </tr>
                  ))}
                  {data.items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                        No users found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border p-3 text-sm text-foreground/80 sm:p-4">
          <span>{data?.total ?? 0} people</span>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <span>
              Page {page} of {pages}
            </span>
            <Button variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </div>
        </div>
      </Card>
    </>
  );
}
