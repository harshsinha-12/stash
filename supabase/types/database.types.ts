export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      activity_events: {
        Row: {
          event_type: Database["public"]["Enums"]["activity_event_type"];
          id: string;
          metadata: NonNullable<Json>;
          occurred_at: string;
          resource_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          event_type: Database["public"]["Enums"]["activity_event_type"];
          id?: string;
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          resource_id?: string | null;
          user_id?: string;
        };
        Update: {
          event_type?: Database["public"]["Enums"]["activity_event_type"];
          id?: string;
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          resource_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_events_resource_fkey";
            columns: ["user_id", "resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["user_id", "id"];
          },
          {
            foreignKeyName: "activity_events_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      collection_resources: {
        Row: {
          collection_id: string;
          created_at: string;
          position: number;
          resource_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          collection_id: string;
          created_at?: string;
          position?: number;
          resource_id: string;
          user_id?: string;
        };
        Update: {
          collection_id?: string;
          created_at?: string;
          position?: number;
          resource_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "collection_resources_collection_fkey";
            columns: ["user_id", "collection_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["user_id", "id"];
          },
          {
            foreignKeyName: "collection_resources_resource_fkey";
            columns: ["user_id", "resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      collections: {
        Row: {
          color: string | null;
          cover_url: string | null;
          created_at: string;
          description: string | null;
          icon: string | null;
          id: string;
          name: string;
          slug: string;
          updated_at: string;
          user_id: string;
          visibility: Database["public"]["Enums"]["visibility"];
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          cover_url?: string | null;
          created_at?: string;
          description?: string | null;
          icon?: string | null;
          id?: string;
          name: string;
          slug: string;
          updated_at?: string;
          user_id?: string;
          visibility?: Database["public"]["Enums"]["visibility"];
        };
        Update: {
          color?: string | null;
          cover_url?: string | null;
          created_at?: string;
          description?: string | null;
          icon?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          updated_at?: string;
          user_id?: string;
          visibility?: Database["public"]["Enums"]["visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "collections_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      course_modules: {
        Row: {
          completed_at: string | null;
          created_at: string;
          id: string;
          position: number;
          resource_id: string;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          position?: number;
          resource_id: string;
          title: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          completed_at?: string | null;
          created_at?: string;
          id?: string;
          position?: number;
          resource_id?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "course_modules_resource_fkey";
            columns: ["user_id", "resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      enrichment_jobs: {
        Row: {
          attempts: number;
          created_at: string;
          finished_at: string | null;
          id: string;
          last_error: string | null;
          lease_until: string | null;
          max_attempts: number;
          next_run_at: string;
          resource_id: string;
          state: Database["public"]["Enums"]["job_state"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          last_error?: string | null;
          lease_until?: string | null;
          max_attempts?: number;
          next_run_at?: string;
          resource_id: string;
          state?: Database["public"]["Enums"]["job_state"];
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          finished_at?: string | null;
          id?: string;
          last_error?: string | null;
          lease_until?: string | null;
          max_attempts?: number;
          next_run_at?: string;
          resource_id?: string;
          state?: Database["public"]["Enums"]["job_state"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "enrichment_jobs_resource_fkey";
            columns: ["user_id", "resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      notes: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          resource_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          resource_id: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          resource_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notes_resource_fkey";
            columns: ["user_id", "resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          created_at: string;
          digest_cadence: Database["public"]["Enums"]["digest_cadence"];
          digest_hour: number;
          digest_weekday: number;
          reminders_enabled: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          digest_cadence?: Database["public"]["Enums"]["digest_cadence"];
          digest_hour?: number;
          digest_weekday?: number;
          reminders_enabled?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          digest_cadence?: Database["public"]["Enums"]["digest_cadence"];
          digest_hour?: number;
          digest_weekday?: number;
          reminders_enabled?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          bio: string | null;
          created_at: string;
          display_name: string | null;
          onboarded_at: string | null;
          profile_visibility: Database["public"]["Enums"]["visibility"];
          timezone: string;
          updated_at: string;
          user_id: string;
          username: string | null;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          onboarded_at?: string | null;
          profile_visibility?: Database["public"]["Enums"]["visibility"];
          timezone?: string;
          updated_at?: string;
          user_id: string;
          username?: string | null;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          onboarded_at?: string | null;
          profile_visibility?: Database["public"]["Enums"]["visibility"];
          timezone?: string;
          updated_at?: string;
          user_id?: string;
          username?: string | null;
        };
        Relationships: [];
      };
      published_collections: {
        Row: {
          collection_id: string;
          color: string | null;
          cover_url: string | null;
          description: string | null;
          icon: string | null;
          id: string;
          published_at: string;
          slug: string;
          title: string;
          updated_at: string;
          user_id: string;
          username: string;
          visibility: Database["public"]["Enums"]["visibility"];
        };
        ComputedFields: never;
        Insert: {
          collection_id: string;
          color?: string | null;
          cover_url?: string | null;
          description?: string | null;
          icon?: string | null;
          id?: string;
          published_at?: string;
          slug: string;
          title: string;
          updated_at?: string;
          user_id?: string;
          username: string;
          visibility: Database["public"]["Enums"]["visibility"];
        };
        Update: {
          collection_id?: string;
          color?: string | null;
          cover_url?: string | null;
          description?: string | null;
          icon?: string | null;
          id?: string;
          published_at?: string;
          slug?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
          username?: string;
          visibility?: Database["public"]["Enums"]["visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "published_collections_collection_fkey";
            columns: ["user_id", "collection_id", "visibility"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["user_id", "id", "visibility"];
          },
          {
            foreignKeyName: "published_collections_username_fkey";
            columns: ["user_id", "username"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id", "username"];
          },
        ];
      };
      published_items: {
        Row: {
          content_type: Database["public"]["Enums"]["content_type"];
          created_at: string;
          description: string | null;
          id: string;
          position: number;
          published_collection_id: string;
          resource_id: string | null;
          site_name: string | null;
          thumbnail_url: string | null;
          title: string | null;
          updated_at: string;
          url: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          content_type?: Database["public"]["Enums"]["content_type"];
          created_at?: string;
          description?: string | null;
          id?: string;
          position?: number;
          published_collection_id: string;
          resource_id?: string | null;
          site_name?: string | null;
          thumbnail_url?: string | null;
          title?: string | null;
          updated_at?: string;
          url: string;
          user_id?: string;
        };
        Update: {
          content_type?: Database["public"]["Enums"]["content_type"];
          created_at?: string;
          description?: string | null;
          id?: string;
          position?: number;
          published_collection_id?: string;
          resource_id?: string | null;
          site_name?: string | null;
          thumbnail_url?: string | null;
          title?: string | null;
          updated_at?: string;
          url?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "published_items_collection_fkey";
            columns: ["user_id", "published_collection_id"];
            isOneToOne: false;
            referencedRelation: "published_collections";
            referencedColumns: ["user_id", "id"];
          },
          {
            foreignKeyName: "published_items_resource_fkey";
            columns: ["user_id", "resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      published_profiles: {
        Row: {
          avatar_url: string | null;
          bio: string | null;
          display_name: string | null;
          published_at: string;
          updated_at: string;
          user_id: string;
          username: string;
          visibility: Database["public"]["Enums"]["visibility"];
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          bio?: string | null;
          display_name?: string | null;
          published_at?: string;
          updated_at?: string;
          user_id?: string;
          username: string;
          visibility?: Database["public"]["Enums"]["visibility"];
        };
        Update: {
          avatar_url?: string | null;
          bio?: string | null;
          display_name?: string | null;
          published_at?: string;
          updated_at?: string;
          user_id?: string;
          username?: string;
          visibility?: Database["public"]["Enums"]["visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "published_profiles_profile_fkey";
            columns: ["user_id", "username", "visibility"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id", "username", "profile_visibility"];
          },
        ];
      };
      reminders: {
        Row: {
          created_at: string;
          due_at: string;
          id: string;
          resource_id: string;
          sent_at: string | null;
          state: Database["public"]["Enums"]["reminder_state"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          due_at: string;
          id?: string;
          resource_id: string;
          sent_at?: string | null;
          state?: Database["public"]["Enums"]["reminder_state"];
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          due_at?: string;
          id?: string;
          resource_id?: string;
          sent_at?: string | null;
          state?: Database["public"]["Enums"]["reminder_state"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reminders_resource_fkey";
            columns: ["user_id", "resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      resource_tags: {
        Row: {
          created_at: string;
          resource_id: string;
          tag_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          resource_id: string;
          tag_id: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          resource_id?: string;
          tag_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resource_tags_resource_fkey";
            columns: ["user_id", "resource_id"];
            isOneToOne: false;
            referencedRelation: "resources";
            referencedColumns: ["user_id", "id"];
          },
          {
            foreignKeyName: "resource_tags_tag_fkey";
            columns: ["user_id", "tag_id"];
            isOneToOne: false;
            referencedRelation: "tags";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      resources: {
        Row: {
          author: string | null;
          completed_at: string | null;
          content_type: Database["public"]["Enums"]["content_type"];
          created_at: string;
          description: string | null;
          domain: string;
          estimated_minutes: number | null;
          favicon_url: string | null;
          favorite: boolean;
          id: string;
          last_opened_at: string | null;
          last_studied_at: string | null;
          metadata_original: NonNullable<Json>;
          metadata_provenance: NonNullable<Json>;
          metadata_status: Database["public"]["Enums"]["metadata_status"];
          normalized_url: string;
          open_count: number;
          priority: number;
          progress: number;
          published_at: string | null;
          resume_url: string | null;
          search_vector: unknown;
          site_name: string | null;
          status: Database["public"]["Enums"]["resource_status"];
          target_date: string | null;
          thumbnail_url: string | null;
          title: string | null;
          updated_at: string;
          url: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          author?: string | null;
          completed_at?: string | null;
          content_type?: Database["public"]["Enums"]["content_type"];
          created_at?: string;
          description?: string | null;
          domain: string;
          estimated_minutes?: number | null;
          favicon_url?: string | null;
          favorite?: boolean;
          id?: string;
          last_opened_at?: string | null;
          last_studied_at?: string | null;
          metadata_original?: NonNullable<Json>;
          metadata_provenance?: NonNullable<Json>;
          metadata_status?: Database["public"]["Enums"]["metadata_status"];
          normalized_url: string;
          open_count?: number;
          priority?: number;
          progress?: number;
          published_at?: string | null;
          resume_url?: string | null;
          search_vector?: never;
          site_name?: string | null;
          status?: Database["public"]["Enums"]["resource_status"];
          target_date?: string | null;
          thumbnail_url?: string | null;
          title?: string | null;
          updated_at?: string;
          url: string;
          user_id?: string;
        };
        Update: {
          author?: string | null;
          completed_at?: string | null;
          content_type?: Database["public"]["Enums"]["content_type"];
          created_at?: string;
          description?: string | null;
          domain?: string;
          estimated_minutes?: number | null;
          favicon_url?: string | null;
          favorite?: boolean;
          id?: string;
          last_opened_at?: string | null;
          last_studied_at?: string | null;
          metadata_original?: NonNullable<Json>;
          metadata_provenance?: NonNullable<Json>;
          metadata_status?: Database["public"]["Enums"]["metadata_status"];
          normalized_url?: string;
          open_count?: number;
          priority?: number;
          progress?: number;
          published_at?: string | null;
          resume_url?: string | null;
          search_vector?: never;
          site_name?: string | null;
          status?: Database["public"]["Enums"]["resource_status"];
          target_date?: string | null;
          thumbnail_url?: string | null;
          title?: string | null;
          updated_at?: string;
          url?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "resources_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
      share_tokens: {
        Row: {
          collection_id: string;
          created_at: string;
          expires_at: string | null;
          id: string;
          label: string | null;
          last_used_at: string | null;
          revoked_at: string | null;
          token_hash: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          collection_id: string;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          label?: string | null;
          last_used_at?: string | null;
          revoked_at?: string | null;
          token_hash: string;
          user_id?: string;
        };
        Update: {
          collection_id?: string;
          created_at?: string;
          expires_at?: string | null;
          id?: string;
          label?: string | null;
          last_used_at?: string | null;
          revoked_at?: string | null;
          token_hash?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "share_tokens_collection_fkey";
            columns: ["user_id", "collection_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["user_id", "id"];
          },
        ];
      };
      tags: {
        Row: {
          color: string | null;
          created_at: string;
          id: string;
          name: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          color?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          color?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tags_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["user_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      capture_links: {
        Args: { links: Json };
        Returns: {
          author: string;
          content_type: Database["public"]["Enums"]["content_type"];
          created_at: string;
          description: string;
          domain: string;
          estimated_minutes: number;
          favicon_url: string;
          id: string;
          is_new: boolean;
          job_id: string;
          metadata_status: Database["public"]["Enums"]["metadata_status"];
          normalized_url: string;
          published_at: string;
          site_name: string;
          thumbnail_url: string;
          title: string;
          url: string;
        }[];
      };
      claim_enrichment_jobs: {
        Args: { batch_size?: number; lease_seconds?: number; only_job_ids?: string[] };
        Returns: {
          attempt: number;
          job_id: string;
          max_attempts: number;
          resource_id: string;
          url: string;
          user_id: string;
        }[];
      };
      complete_enrichment_job: {
        Args: {
          attempt: number;
          fields: Json;
          job_id: string;
          originals?: Json;
          provenance: Json;
          status: Database["public"]["Enums"]["metadata_status"];
        };
        Returns: boolean;
      };
      fail_enrichment_job: {
        Args: { attempt: number; error: string; job_id: string; retry_in_seconds?: number };
        Returns: Database["public"]["Enums"]["job_state"];
      };
      retry_enrichment: { Args: { target_resource_id: string }; Returns: string };
      username_status: { Args: { candidate: string }; Returns: string };
    };
    Enums: {
      activity_event_type:
        | "saved"
        | "opened"
        | "status_changed"
        | "progress_updated"
        | "completed"
        | "favorited"
        | "unfavorited"
        | "archived"
        | "note_added"
        | "rediscovered"
        | "time_logged";
      content_type:
        | "article"
        | "course"
        | "paper"
        | "video"
        | "podcast"
        | "repository"
        | "tool"
        | "website"
        | "social_post"
        | "social_article"
        | "inspiration"
        | "other";
      digest_cadence: "off" | "weekly";
      job_state: "queued" | "running" | "succeeded" | "failed" | "cancelled";
      metadata_status: "pending" | "ready" | "partial" | "failed";
      reminder_state: "scheduled" | "sent" | "dismissed" | "cancelled";
      resource_status: "saved" | "queued" | "in_progress" | "completed" | "archived";
      visibility: "private" | "unlisted" | "public";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      activity_event_type: [
        "saved",
        "opened",
        "status_changed",
        "progress_updated",
        "completed",
        "favorited",
        "unfavorited",
        "archived",
        "note_added",
        "rediscovered",
        "time_logged",
      ],
      content_type: [
        "article",
        "course",
        "paper",
        "video",
        "podcast",
        "repository",
        "tool",
        "website",
        "social_post",
        "social_article",
        "inspiration",
        "other",
      ],
      digest_cadence: ["off", "weekly"],
      job_state: ["queued", "running", "succeeded", "failed", "cancelled"],
      metadata_status: ["pending", "ready", "partial", "failed"],
      reminder_state: ["scheduled", "sent", "dismissed", "cancelled"],
      resource_status: ["saved", "queued", "in_progress", "completed", "archived"],
      visibility: ["private", "unlisted", "public"],
    },
  },
} as const;
