"use client";

import { copyText } from "@/shared/utils/clipboard";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PERMISSION_GROUPS, PERMISSION_ITEMS } from "@/config/permissions";
import { Badge, Card } from "@/shared/ui/panel";
import { btnGhost, btnPrimary, errorCls, inputCls, labelCls } from "@/shared/ui/styles";
import { formatDateTime } from "@/shared/utils/money";
import {
  addMemberAction,
  deleteRoleAction,
  removeMemberAction,
  resetMemberTwoFactorAction,
  resetMemberPasswordAction,
  saveRoleAction,
  updateMemberAction,
  type TeamActionResult,
} from "../actions/team.actions";
import { confirmDialog } from "@/shared/ui/dialog";

export interface MemberItem {
  id: number;
  name: string;
  email: string;
  roleId: number;
  roleName: string;
  isOwner: boolean;
  status: "active" | "disabled";
  lastLoginAt: number | null;
  isSelf: boolean;
  twoFactor: boolean;
}

export interface RoleItem {
  id: number;
  name: string;
  permissions: string[];
  isSystem: boolean;
  isOwnerRole: boolean;
  memberCount: number;
}

function SecretNotice({ title, secret, onClose }: { title: string; secret: string; onClose: () => void }) {
  return (
    <div className="mb-4 space-y-2 rounded-xl bg-sky-50 p-4 text-sm text-sky-800 ring-1 ring-sky-100 ring-inset">
      <p className="font-medium">{title}</p>
      <div className="flex items-center gap-2">
        <code className="flex-1 truncate rounded-lg bg-white px-3 py-2 font-mono text-xs text-ink ring-1 ring-sky-200">
          {secret}
        </code>
        <button type="button" onClick={() => void copyText(secret)} className={`${btnGhost} h-9 px-3 text-xs`}>
          คัดลอก
        </button>
      </div>
      <p className="text-xs opacity-80">ส่งรหัสนี้ให้สมาชิกเอง จะไม่แสดงอีก ให้เปลี่ยนรหัสผ่านที่หน้าตั้งค่าหลังเข้าสู่ระบบ</p>
      <button type="button" onClick={onClose} className="text-xs underline underline-offset-4">
        ปิด
      </button>
    </div>
  );
}

export function TeamManager({
  members,
  roles,
  canManage,
}: {
  members: MemberItem[];
  roles: RoleItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState<{ title: string; value: string } | null>(null);
  const [adding, setAdding] = useState(false);
  const [editingRole, setEditingRole] = useState<number | "new" | null>(null);

  function run(task: () => Promise<TeamActionResult>, after?: (r: TeamActionResult) => void) {
    setError(null);
    startTransition(async () => {
      const result = await task();
      if (!result.ok) return setError(result.error);
      after?.(result);
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {error && <p className={errorCls}>{error}</p>}

      <Card
        title="สมาชิกทีม"
        action={
          canManage && (
            <button type="button" onClick={() => setAdding((v) => !v)} className={`${btnGhost} h-8 px-3 text-xs`}>
              + เพิ่มสมาชิก
            </button>
          )
        }
      >
        <div className="px-5 py-4">
          {secret && <SecretNotice title={secret.title} secret={secret.value} onClose={() => setSecret(null)} />}
          {adding && (
            <form
              action={(formData) =>
                run(
                  () => addMemberAction(formData),
                  (result) => {
                    if (result.ok && result.secret)
                      setSecret({ title: "สร้างสมาชิกแล้ว รหัสผ่านชั่วคราว:", value: result.secret });
                    setAdding(false);
                  },
                )
              }
              className="mb-4 grid gap-3 rounded-xl bg-black/[0.03] p-4 ring-1 ring-black/[0.05] sm:grid-cols-4"
            >
              <div>
                <label className={labelCls}>ชื่อ</label>
                <input name="name" required maxLength={60} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>อีเมล</label>
                <input name="email" type="email" required className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>บทบาท</label>
                <select name="roleId" required defaultValue="" className={inputCls}>
                  <option value="" disabled>
                    เลือกบทบาท
                  </option>
                  {roles
                    .filter((r) => !r.isOwnerRole)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex items-end">
                <button type="submit" disabled={pending} className={`${btnPrimary} h-11`}>
                  สร้างสมาชิก
                </button>
              </div>
            </form>
          )}

          <ul className="divide-y divide-black/[0.06] rounded-2xl ring-1 ring-black/[0.06]">
            {members.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{member.name}</span>
                    {member.isSelf && <span className="text-[11px] text-black/35">(คุณ)</span>}
                    {member.status === "disabled" && <Badge tone="slate">ปิดใช้งาน</Badge>}
                    <Badge tone={member.twoFactor ? "green" : "slate"}>
                      {member.twoFactor ? "2FA เปิด" : "ไม่มี 2FA"}
                    </Badge>
                  </div>
                  <div className="truncate text-xs text-black/40">
                    {member.email} · เข้าล่าสุด {member.lastLoginAt ? formatDateTime(member.lastLoginAt) : "ยังไม่เคย"}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canManage && !member.isOwner ? (
                    <select
                      defaultValue={member.roleId}
                      disabled={pending}
                      onChange={(e) => run(() => updateMemberAction(member.id, Number(e.target.value), member.status))}
                      className="h-8 rounded-lg border border-black/10 bg-white px-2 text-xs"
                      aria-label="บทบาท"
                    >
                      {roles
                        .filter((r) => !r.isOwnerRole)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                    </select>
                  ) : (
                    <Badge tone="green">{member.roleName}</Badge>
                  )}
                  {canManage && !member.isOwner && (
                    <>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          run(() =>
                            updateMemberAction(
                              member.id,
                              member.roleId,
                              member.status === "active" ? "disabled" : "active",
                            ),
                          )
                        }
                        className="text-xs text-black/50 underline underline-offset-4 hover:text-ink"
                      >
                        {member.status === "active" ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={async () => {
                          const sure = await confirmDialog({
                            title: `รีเซ็ตรหัสผ่านของ ${member.name}?`,
                            message: "ระบบจะสร้างรหัสผ่านชั่วคราวให้ รหัสเดิมใช้ไม่ได้ทันที",
                            confirmLabel: "รีเซ็ตรหัสผ่าน",
                          });
                          if (!sure) return;
                          run(
                            () => resetMemberPasswordAction(member.id),
                            (r) =>
                              r.ok && r.secret && setSecret({ title: `รหัสผ่านใหม่ของ ${member.name}:`, value: r.secret }),
                          );
                        }}
                        className="text-xs text-black/50 underline underline-offset-4 hover:text-ink"
                      >
                        รีเซ็ตรหัสผ่าน
                      </button>
                      {member.twoFactor && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={async () => {
                            const sure = await confirmDialog({
                              title: `รีเซ็ต 2FA ของ ${member.name}?`,
                              message: "ปิดการยืนยัน 2 ขั้นของสมาชิกคนนี้ ต้องตั้งค่าใหม่เองหลังเข้าระบบ",
                              confirmLabel: "รีเซ็ต 2FA",
                              tone: "danger",
                            });
                            if (sure) run(() => resetMemberTwoFactorAction(member.id));
                          }}
                          className="text-xs text-black/50 underline underline-offset-4 hover:text-ink"
                        >
                          รีเซ็ต 2FA
                        </button>
                      )}
                      {!member.isSelf && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={async () => {
                            const sure = await confirmDialog({
                              title: `ลบ ${member.name} ออกจากทีม?`,
                              message: "สมาชิกจะเข้าสู่ระบบหลังบ้านไม่ได้อีก",
                              confirmLabel: "ลบสมาชิก",
                              tone: "danger",
                            });
                            if (sure) run(() => removeMemberAction(member.id));
                          }}
                          className="text-xs text-black/40 underline underline-offset-4 hover:text-rose-400"
                        >
                          ลบ
                        </button>
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Card>

      <Card
        title="บทบาทและสิทธิ์"
        action={
          canManage && (
            <button type="button" onClick={() => setEditingRole("new")} className={`${btnGhost} h-8 px-3 text-xs`}>
              + สร้างบทบาท
            </button>
          )
        }
      >
        <div className="space-y-4 px-5 py-4">
          {editingRole === "new" && (
            <RoleEditor
              key="new"
              role={null}
              pending={pending}
              onCancel={() => setEditingRole(null)}
              onSave={(name, perms) =>
                run(
                  () => saveRoleAction(null, name, perms),
                  () => setEditingRole(null),
                )
              }
            />
          )}
          {roles.map((role) =>
            editingRole === role.id ? (
              <RoleEditor
                key={role.id}
                role={role}
                pending={pending}
                onCancel={() => setEditingRole(null)}
                onSave={(name, perms) =>
                  run(
                    () => saveRoleAction(role.id, name, perms),
                    () => setEditingRole(null),
                  )
                }
              />
            ) : (
              <div key={role.id} className="rounded-2xl p-4 ring-1 ring-black/[0.07]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold">{role.name}</h3>
                    {role.isSystem && <Badge tone="slate">ระบบ</Badge>}
                    <span className="text-xs text-black/35">{role.memberCount} คน</span>
                  </div>
                  {canManage && !role.isOwnerRole && (
                    <div className="flex gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => setEditingRole(role.id)}
                        className="text-black/55 underline underline-offset-4 hover:text-ink"
                      >
                        แก้สิทธิ์
                      </button>
                      {!role.isSystem && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={async () => {
                            const sure = await confirmDialog({
                              title: `ลบบทบาท “${role.name}”?`,
                              message: "ลบได้เฉพาะบทบาทที่ไม่มีสมาชิกใช้อยู่",
                              confirmLabel: "ลบบทบาท",
                              tone: "danger",
                            });
                            if (sure) run(() => deleteRoleAction(role.id));
                          }}
                          className="text-black/40 underline underline-offset-4 hover:text-rose-400"
                        >
                          ลบ
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {role.isOwnerRole ? (
                    <span className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-black/55">ทุกสิทธิ์</span>
                  ) : role.permissions.length === 0 ? (
                    <span className="text-xs text-black/35">ไม่มีสิทธิ์</span>
                  ) : (
                    PERMISSION_ITEMS.filter((item) => role.permissions.includes(item.key)).map((item) => (
                      <span key={item.key} className="rounded-md bg-black/[0.05] px-2 py-0.5 text-[11px] text-black/55">
                        {item.label}
                      </span>
                    ))
                  )}
                </div>
              </div>
            ),
          )}
        </div>
      </Card>
    </div>
  );
}

function RoleEditor({
  role,
  pending,
  onSave,
  onCancel,
}: {
  role: RoleItem | null;
  pending: boolean;
  onSave: (name: string, permissions: string[]) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(role?.name ?? "");
  const [selected, setSelected] = useState<Set<string>>(new Set(role?.permissions ?? []));

  const toggle = (key: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  return (
    <div className="space-y-4 rounded-2xl bg-black/[0.03] p-4 ring-1 ring-black/[0.06]">
      <div>
        <label className={labelCls}>ชื่อบทบาท</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={Boolean(role?.isSystem)}
          maxLength={30}
          className={`${inputCls} sm:max-w-xs`}
        />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {PERMISSION_GROUPS.map((group) => (
          <div key={group.title}>
            <div className="mb-2 text-xs font-medium text-black/50">{group.title}</div>
            <div className="space-y-1.5">
              {group.items.map((item) => (
                <label key={item.key} className="flex cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.has(item.key)}
                    onChange={() => toggle(item.key)}
                    className="mt-1 accent-white"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => onSave(name, [...selected])}
          className={`${btnPrimary} h-10 w-auto px-5`}
        >
          บันทึก
        </button>
        <button type="button" onClick={onCancel} className={btnGhost}>
          ยกเลิก
        </button>
      </div>
    </div>
  );
}
