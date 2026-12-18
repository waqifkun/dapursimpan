import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { RecipeStatusSchema } from "@/types/database";

const PatchRecipeSchema = z.object({
  status: RecipeStatusSchema.optional(),
  addNote: z.string().trim().min(1).max(1000).optional(),
  deleteNoteId: z.string().uuid().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
    }

    const { data, error } = await supabase
      .from("recipes")
      .select(
        `
        id,
        title,
        description,
        source_type,
        servings,
        total_time_minutes,
        status,
        thumbnail_url,
        created_at,
        updated_at,
        source_posts ( id, canonical_url, original_url, platform ),
        recipe_ingredients ( id, name, amount, unit, notes, order_index ),
        recipe_steps ( id, step_number, instruction, timer_seconds ),
        recipe_notes ( id, note, created_at, source_posts ( id, canonical_url, platform ) ),
        recipe_tags ( tags ( id, name ) )
      `,
      )
      .eq("id", id)
      .maybeSingle();

    if (error) {
      console.error("GET /api/recipes/[id] error:", error);
      return NextResponse.json(
        { error: "Gagal mengambil detail resep." },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Resep tidak ditemukan." },
        { status: 404 },
      );
    }

    return NextResponse.json({ recipe: data });
  } catch (error) {
    console.error("GET /api/recipes/[id] unexpected error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat membuka resep." },
      { status: 500 },
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = PatchRecipeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Permintaan pembaruan tidak valid." },
        { status: 400 },
      );
    }

    const { status, addNote, deleteNoteId } = parsed.data;

    if (status) {
      const { error } = await supabase
        .from("recipes")
        .update({ status })
        .eq("id", id)
        .eq("user_id", user.id);

      if (error) {
        console.error("Update recipe status error:", error);
        return NextResponse.json(
          { error: "Gagal mengubah status resep." },
          { status: 500 },
        );
      }
    }

    let createdNote: { id: string; note: string; created_at: string } | null =
      null;
    if (addNote) {
      const { data: noteRow, error: noteError } = await supabase
        .from("recipe_notes")
        .insert({
          recipe_id: id,
          note: addNote,
        })
        .select("id, note, created_at")
        .single();

      if (noteError) {
        console.error("Add recipe note error:", noteError);
        return NextResponse.json(
          { error: "Gagal menyimpan catatan." },
          { status: 500 },
        );
      }

      createdNote = noteRow;
    }

    if (deleteNoteId) {
      const { error: deleteNoteError } = await supabase
        .from("recipe_notes")
        .delete()
        .eq("id", deleteNoteId)
        .eq("recipe_id", id);

      if (deleteNoteError) {
        console.error("Delete recipe note error:", deleteNoteError);
        return NextResponse.json(
          { error: "Gagal menghapus catatan." },
          { status: 500 },
        );
      }
    }

    return NextResponse.json({ ok: true, note: createdNote });
  } catch (error) {
    console.error("PATCH /api/recipes/[id] error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memperbarui resep." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Belum masuk." }, { status: 401 });
    }

    const { error } = await supabase
      .from("recipes")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      console.error("DELETE /api/recipes/[id] error:", error);
      return NextResponse.json(
        { error: "Gagal menghapus resep." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/recipes/[id] unexpected error:", error);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menghapus resep." },
      { status: 500 },
    );
  }
}
